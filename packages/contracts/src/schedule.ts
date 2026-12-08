import type { Settings, Availability, Product, Category } from './index.js';
/** Expand into a cyclic week; even cross-midnight/week-boundary collisions are rejected. */
export function scheduleConflicts(slots: Availability) {
  const conflicts = new Set<number>();
  const week = 7 * 24 * 60;
  const ranges: { start: number; end: number; slot: number }[] = [];
  for (const [index, slot] of slots.entries())
    for (const day of slot.days) {
      const start = day * 1440 + Number(slot.start.slice(0, 2)) * 60 + Number(slot.start.slice(3));
      let end = day * 1440 + Number(slot.end.slice(0, 2)) * 60 + Number(slot.end.slice(3));
      if (end <= start) end += 1440;
      for (const shift of [-week, 0, week])
        ranges.push({ start: start + shift, end: end + shift, slot: index });
    }
  for (let i = 0; i < ranges.length; i++)
    for (let j = i + 1; j < ranges.length; j++) {
      const a = ranges[i]!,
        b = ranges[j]!;
      if (a.start < b.end && b.start < a.end) {
        conflicts.add(a.slot);
        conflicts.add(b.slot);
      }
    }
  return [...conflicts];
}

export const scheduleOverlaps = (slots: Availability) => scheduleConflicts(slots).length > 0;

/** Local wall-clock windows; end is exclusive and overnight periods include the next day. */
export function matchingTimeSlot<T extends Availability[number]>(
  slots: readonly T[],
  timezone: string,
  now = new Date(),
): T | undefined {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday!);
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return slots.find((slot) => {
    const start = minutes(slot.start),
      end = minutes(slot.end);
    if (start === end) return false;
    return slot.days.some((slotDay) =>
      end > start
        ? day === slotDay && minute >= start && minute < end
        : (day === slotDay && minute >= start) || (day === (slotDay + 1) % 7 && minute < end),
    );
  });
}
export const availableAt = (slots: Availability | undefined, timezone: string, now = new Date()) =>
  !slots?.length || !!matchingTimeSlot(slots, timezone, now);

export function productOrderable(
  product: Product,
  categories: Category[],
  timezone: string,
  now = new Date(),
) {
  const category = categories.find((category) => category.id === product.categoryId);
  return (
    product.available &&
    category?.available !== false &&
    !product.archived &&
    availableAt(product.availability, timezone, now) &&
    availableAt(category?.availability, timezone, now)
  );
}

export const validAvailability = (slots: Availability | undefined) =>
  !slots?.length || (slots.every((slot) => slot.start !== slot.end) && !scheduleOverlaps(slots));

/** Convert venue wall time, including repeated hours and the first real minute after a DST gap. */
export function venueTime(date: Date, time: string, timezone: string): Date[] {
  const wanted = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    Number(time.slice(0, 2)),
    Number(time.slice(3)),
  );
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const wall = (at: number) => {
    const p = Object.fromEntries(format.formatToParts(at).map((part) => [part.type, part.value]));
    return Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour),
      Number(p.minute),
    );
  };
  const candidates = [
    ...new Set(
      [-36, 0, 36].map((hours) => {
        const at = wanted + hours * 3600000;
        return wanted - (wall(at) - at);
      }),
    ),
  ].sort((a, b) => a - b);
  const exact = candidates.filter((at) => wall(at) === wanted);
  if (exact.length) return exact.map((at) => new Date(at));
  for (let at = candidates[0]!; at <= candidates[candidates.length - 1]!; at += 60000)
    if (wall(at) >= wanted) return [new Date(at)];
  return [];
}
export function venueDate(timezone: string, now = new Date(), offset = 0): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return new Date(
    Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + offset),
  );
}
export function nextAvailableAt(
  slots: Availability | undefined,
  timezone: string,
  now = new Date(),
  additional?: Availability,
): Date | undefined {
  if (availableAt(slots, timezone, now) && availableAt(additional, timezone, now)) return now;
  const candidates: Date[] = [];
  for (let offset = 0; offset <= 8; offset++) {
    const date = venueDate(timezone, now, offset);
    for (const slot of [...(slots ?? []), ...(additional ?? [])])
      if (slot.days.includes(date.getUTCDay()))
        candidates.push(...venueTime(date, slot.start, timezone));
  }
  return candidates
    .sort((a, b) => a.getTime() - b.getTime())
    .find(
      (at) => at > now && availableAt(slots, timezone, at) && availableAt(additional, timezone, at),
    );
}

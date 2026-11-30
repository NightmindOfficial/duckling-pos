import type { Settings } from './index.js';
/** Expand into a cyclic week; even cross-midnight/week-boundary collisions are rejected. */
export function scheduleConflicts(slots: Settings['acceptanceSchedule']) {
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

export const scheduleOverlaps = (slots: Settings['acceptanceSchedule']) =>
  scheduleConflicts(slots).length > 0;

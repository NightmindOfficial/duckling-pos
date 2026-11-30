import type { Settings } from '@duckling/contracts';

/** Minutes in the venue's local timezone; overnight slots also match the following day. */
export function acceptance(settings: Settings, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: settings.timezone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday!);
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const slot = settings.acceptanceSchedule.find((slot) => {
    const start = minutes(slot.start),
      end = minutes(slot.end);
    return slot.days.some((slotDay) =>
      end > start
        ? day === slotDay && minute >= start && minute < end
        : (day === slotDay && minute >= start) || (day === (slotDay + 1) % 7 && minute < end),
    );
  });
  const scheduled = settings.acceptanceMode === 'schedule';
  const mode = scheduled
    ? (slot?.mode ?? settings.outsideSchedule)
    : settings.acceptanceMode === 'always'
      ? 'automatic'
      : 'manual';
  return {
    isOpen: settings.isOpen && mode !== 'closed',
    autoAccept: mode === 'automatic',
    inSchedule: !!slot,
  };
}
export { scheduleOverlaps } from '@duckling/contracts';

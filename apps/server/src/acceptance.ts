import type { Settings } from '@duckling/contracts';
import { matchingTimeSlot } from '@duckling/contracts';

/** Minutes in the venue's local timezone; overnight slots also match the following day. */
export function acceptance(settings: Settings, now = new Date()) {
  const slot = matchingTimeSlot(settings.acceptanceSchedule, settings.timezone, now);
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

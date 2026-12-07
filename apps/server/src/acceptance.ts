import type { Settings } from '@duckling/contracts';
import { matchingTimeSlot } from '@duckling/contracts';

/** Minutes in the venue's local timezone; overnight slots also match the following day. */
export function acceptance(settings: Settings, now = new Date(), invited = false) {
  const policy = invited ? (settings.invitationAcceptance ?? settings) : settings;
  const slot = matchingTimeSlot(policy.acceptanceSchedule, settings.timezone, now);
  const scheduled = policy.acceptanceMode === 'schedule';
  const mode = scheduled
    ? (slot?.mode ?? policy.outsideSchedule)
    : policy.acceptanceMode === 'always'
      ? 'automatic'
      : 'manual';
  return {
    isOpen: settings.isOpen && mode !== 'closed',
    autoAccept: mode === 'automatic',
    inSchedule: !!slot,
  };
}
export { scheduleOverlaps } from '@duckling/contracts';

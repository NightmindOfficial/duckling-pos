import { Plus, Trash2, Clock } from 'lucide-react';
import { scheduleConflicts } from '@duckling/contracts/schedule';
import type { Settings } from '@duckling/contracts';
import { useLocale } from './i18n';

const groups = [
  ['1,2,3,4', 'Mon–Thu'],
  ['1,2,3,4,5', 'Mon–Fri'],
  ['1,2,3,4,5,6', 'Mon–Sat'],
  ['5,6,0', 'Fri–Sun'],
  ['6,0', 'Sat–Sun'],
  ['1,2,3,4,5,6,0', 'Every day'],
] as const;
const weekdayOrder = (day: number) => (day + 6) % 7;
export function sortedPeriods<T extends { days: number[]; start: string; end: string }>(
  periods: readonly T[],
): T[] {
  return periods
    .map((period) => ({
      ...period,
      days: [...period.days].sort((a, b) => weekdayOrder(a) - weekdayOrder(b)),
    }))
    .sort(
      (a, b) =>
        weekdayOrder(a.days[0] ?? 1) - weekdayOrder(b.days[0] ?? 1) ||
        a.start.localeCompare(b.start) ||
        a.end.localeCompare(b.end),
    );
}
export function daysLabel(days: number[], locale: string) {
  days = [...days].sort((a, b) => weekdayOrder(a) - weekdayOrder(b));
  const group = groups.find(([value]) => value === days.join(','));
  const names: Record<string, string> = {
    'Mon–Thu': 'Mo–Do',
    'Mon–Fri': 'Mo–Fr',
    'Mon–Sat': 'Mo–Sa',
    'Fri–Sun': 'Fr–So',
    'Sat–Sun': 'Sa–So',
    'Every day': 'Täglich',
  };
  return group
    ? locale === 'de'
      ? names[group[1]]
      : group[1]
    : days
        .map((day) =>
          new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
            new Date(Date.UTC(2024, 0, 7 + day)),
          ),
        )
        .join(', ');
}
export function ScheduleEditor({
  value,
  onChange,
  availabilityOnly = false,
}: {
  value: Settings['acceptanceSchedule'];
  onChange: (value: Settings['acceptanceSchedule']) => void;
  availabilityOnly?: boolean;
}) {
  const { t, locale } = useLocale();
  const conflicts = scheduleConflicts(value);
  const change = (index: number, patch: Partial<Settings['acceptanceSchedule'][number]>) =>
    onChange(value.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)));
  return (
    <div className={`schedule-editor ${availabilityOnly ? 'availability-schedule' : ''}`}>
      <div className="schedule-intro">
        <Clock size={20} />
        <p>
          {t(
            availabilityOnly
              ? 'Available during these periods. Periods may touch, but cannot overlap.'
              : 'Each period defines whether orders are accepted automatically, manually or not at all. Periods may touch, but cannot overlap.',
          )}
        </p>
      </div>
      {value.map((slot, index) => (
        <fieldset
          key={index}
          className={`schedule-rule ${conflicts.includes(index) ? 'conflict' : ''}`}
        >
          <legend>
            {t('Period')} {index + 1}
          </legend>
          <div className="schedule-rule-grid">
            <label>
              {t('Days')}
              <select
                aria-label={`${t('Days')} ${index + 1}`}
                value={slot.days.join(',')}
                onChange={(e) => change(index, { days: e.target.value.split(',').map(Number) })}
              >
                <optgroup label={t('Day groups')}>
                  {groups.map(([key, label]) => (
                    <option key={key} value={key}>
                      {t(label)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t('Individual weekdays')}>
                  {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                    <option value={String(day)} key={day}>
                      {new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
                        new Date(Date.UTC(2024, 0, 7 + day)),
                      )}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            {(['start', 'end'] as const).map((key) => (
              <label key={key}>
                {t(key === 'start' ? 'From' : 'Until')}
                <input
                  required
                  type="time"
                  aria-label={`${t(key === 'start' ? 'From' : 'Until')} ${index + 1}`}
                  value={slot[key]}
                  onChange={(e) => change(index, { [key]: e.target.value })}
                />
              </label>
            ))}
            {!availabilityOnly && (
              <label>
                {t('During this period')}
                <select
                  value={slot.mode}
                  aria-label={`${t('During this period')} ${index + 1}`}
                  onChange={(e) => change(index, { mode: e.target.value as typeof slot.mode })}
                >
                  <option value="automatic">{t('Automatically accept')}</option>
                  <option value="manual">{t('Accept manually')}</option>
                  <option value="closed">{t('Closed')}</option>
                </select>
              </label>
            )}
            <button
              type="button"
              className="icon-button danger"
              aria-label={`${t('Remove period')} ${index + 1}`}
              onClick={() => onChange(value.filter((_, i) => i !== index))}
            >
              <Trash2 size={18} />
            </button>
          </div>
          {slot.end < slot.start && <p className="hint">{t('Ends on the following day.')}</p>}
          {slot.start === slot.end && (
            <p className="danger" role="alert">
              {t('Start and end time must differ.')}
            </p>
          )}
          {conflicts.includes(index) && (
            <p className="danger" role="alert">
              {t('This period overlaps another period. Adjust the days or times.')}
            </p>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        className="secondary"
        onClick={() =>
          onChange([
            ...value,
            { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', mode: 'automatic' },
          ])
        }
      >
        <Plus size={17} />
        {t('Add time period')}
      </button>
    </div>
  );
}

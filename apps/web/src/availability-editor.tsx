import type { Availability } from '@duckling/contracts';
import { ScheduleEditor } from './schedule';
import { useLocale } from './i18n';

export function AvailabilityEditor({
  value = [],
  onChange,
  timezone,
}: {
  value?: Availability;
  onChange: (value: Availability) => void;
  timezone?: string;
}) {
  const { t } = useLocale();
  return (
    <section className="availability-editor">
      <p className="hint">
        {t(
          'Without periods, this is available at any time. Product and category periods must both match. Overnight periods end on the following day.',
        )}
        {timezone && ` ${t('Timezone')}: ${timezone}`}
      </p>
      <ScheduleEditor
        availabilityOnly
        value={value.map((slot) => ({ ...slot, mode: 'automatic' }))}
        onChange={(slots) => onChange(slots.map(({ mode: _, ...slot }) => slot))}
      />
    </section>
  );
}

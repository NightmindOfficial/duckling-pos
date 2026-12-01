import type { ServiceMode } from '@duckling/contracts';
import { useLocale } from './i18n';
export function ServiceModeEditor({
  value,
  change,
}: {
  value?: ServiceMode[];
  change: (value: ServiceMode[] | undefined) => void;
}) {
  const { t } = useLocale();
  const selected = !value || value.length === 2 ? 'both' : value[0];
  return (
    <label className="service-mode-editor">
      {t('Available for')}
      <select
        value={selected}
        onChange={(event) =>
          change(event.target.value === 'both' ? undefined : [event.target.value as ServiceMode])
        }
      >
        <option value="both">{t('Both order methods')}</option>
        <option value="dine-in">{t('For here only')}</option>
        <option value="takeaway">{t('Takeaway only')}</option>
      </select>
    </label>
  );
}

import { useState } from 'react';
import { Globe2, Link2, PauseCircle, Check } from 'lucide-react';
import type { Settings } from '@duckling/contracts';
import { Switch } from './components';
import { ScheduleEditor } from './schedule';
import { useLocale } from './i18n';

type Policy = Pick<Settings, 'acceptanceMode' | 'acceptanceSchedule' | 'outsideSchedule'>;
export function AcceptanceSettings({
  value,
  change,
}: {
  value: Settings;
  change: <K extends keyof Settings>(key: K, next: Settings[K]) => void;
}) {
  const { t } = useLocale();
  const [audience, setAudience] = useState<'public' | 'invitation'>('public');
  const selectedAudience = value.publicAccessEnabled ? audience : 'invitation';
  const invited = value.invitationAcceptance ?? value;
  const policy = selectedAudience === 'public' ? value : invited;
  const inherited =
    value.publicAccessEnabled && selectedAudience === 'invitation' && !value.invitationAcceptance;
  function update<K extends keyof Policy>(key: K, next: Settings[K]) {
    if (
      selectedAudience === 'public' ||
      (!value.publicAccessEnabled && !value.invitationAcceptance)
    )
      change(key, next);
    else if (value.invitationAcceptance)
      change('invitationAcceptance', { ...value.invitationAcceptance, [key]: next });
  }
  const summary = (p: Policy) =>
    t(
      p.acceptanceMode === 'always'
        ? 'Always automatically accept'
        : p.acceptanceMode === 'manual'
          ? 'Manually accept'
          : 'Opening-hours schedule',
    );
  return (
    <div className="acceptance-rules">
      <section className="acceptance-master">
        <span className="acceptance-master-icon">
          <PauseCircle size={24} aria-hidden="true" />
        </span>
        <div>
          <label className="setting-toggle">
            <span>{t('Accept new guest orders')}</span>
            <Switch
              label={t('Accept new guest orders')}
              checked={value.isOpen}
              change={(open) => change('isOpen', open)}
            />
          </label>
          <p>
            {t(
              'This main switch pauses both public ordering and invitation links. It does not change their rules.',
            )}
          </p>
        </div>
      </section>
      {value.publicAccessEnabled && (
        <>
          <p>
            {t(
              'Choose whose orders you want to configure. The cards always show both effective rules.',
            )}
          </p>
          <div className="acceptance-audiences" role="tablist" aria-label={t('Ordering access')}>
            <button
              type="button"
              role="tab"
              aria-selected={selectedAudience === 'public'}
              aria-label={t('Public ordering')}
              onClick={() => setAudience('public')}
            >
              <Globe2 size={24} />
              <span>
                <strong>{t('Public ordering')}</strong>
                <span>{summary(value)}</span>
                <small>
                  {t(
                    value.publicAccessEnabled
                      ? 'Access without an invitation is enabled.'
                      : 'Public access is disabled under Access.',
                  )}
                </small>
              </span>
              {selectedAudience === 'public' && <Check size={18} />}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={selectedAudience === 'invitation'}
              aria-label={t('Invitation links')}
              onClick={() => setAudience('invitation')}
            >
              <Link2 size={24} />
              <span>
                <strong>{t('Invitation links')}</strong>
                <span>{summary(invited)}</span>
                <small>
                  {t(
                    value.invitationAcceptance
                      ? 'Uses separate invitation rules.'
                      : 'Follows the public rules.',
                  )}
                </small>
              </span>
              {selectedAudience === 'invitation' && <Check size={18} />}
            </button>
          </div>
        </>
      )}
      <section
        className="acceptance-policy"
        role="tabpanel"
        aria-label={t(
          selectedAudience === 'public' ? 'Public ordering rules' : 'Invitation ordering rules',
        )}
      >
        <h3>
          {t(selectedAudience === 'public' ? 'Public ordering rules' : 'Invitation ordering rules')}
        </h3>
        {value.publicAccessEnabled && selectedAudience === 'invitation' && (
          <label className="setting-toggle">
            <span>{t('Use the public rules for invitations')}</span>
            <Switch
              label={t('Use the public rules for invitations')}
              checked={!value.invitationAcceptance}
              change={(shared) =>
                change(
                  'invitationAcceptance',
                  shared
                    ? undefined
                    : {
                        acceptanceMode: value.acceptanceMode,
                        acceptanceSchedule: value.acceptanceSchedule,
                        outsideSchedule: value.outsideSchedule,
                      },
                )
              }
            />
          </label>
        )}
        {inherited ? (
          <div className="acceptance-inherited">
            <strong>{summary(value)}</strong>
            <p>
              {t(
                'Changes to public rules also apply to invitations. Turn off sharing above to configure invitations independently.',
              )}
            </p>
            <button className="secondary" type="button" onClick={() => setAudience('public')}>
              {t('Edit public rules')}
            </button>
          </div>
        ) : (
          <>
            {value.publicAccessEnabled && selectedAudience === 'invitation' && (
              <p className="hint">
                {t(
                  'These rules apply only to invitation links. Public opening hours remain independent.',
                )}
              </p>
            )}
            <label>
              {t('Acceptance mode')}
              <select
                value={policy.acceptanceMode}
                onChange={(e) =>
                  update('acceptanceMode', e.target.value as Policy['acceptanceMode'])
                }
              >
                <option value="manual">{t('Manually accept')}</option>
                <option value="always">{t('Always automatically accept')}</option>
                <option value="schedule">{t('Opening-hours schedule')}</option>
              </select>
            </label>
            {policy.acceptanceMode === 'schedule' && (
              <>
                <p className="hint">
                  {t(
                    'Periods use the business timezone and may cross midnight. Guests see their applicable opening hours in the menu header.',
                  )}
                </p>
                <ScheduleEditor
                  value={policy.acceptanceSchedule}
                  onChange={(slots) => update('acceptanceSchedule', slots)}
                />
                <label>
                  {t('Outside the schedule')}
                  <select
                    value={policy.outsideSchedule}
                    onChange={(e) =>
                      update('outsideSchedule', e.target.value as Policy['outsideSchedule'])
                    }
                  >
                    <option value="closed">{t('Close guest ordering')}</option>
                    <option value="manual">{t('Accept manually')}</option>
                    <option value="automatic">{t('Automatically accept')}</option>
                  </select>
                </label>
              </>
            )}
          </>
        )}
      </section>
      <section className="acceptance-common">
        <h3>{t('For all guest orders')}</h3>
        <label className="setting-toggle">
          <span>{t('Automatically decline unanswered orders')}</span>
          <Switch
            label={t('Automatically decline unanswered orders')}
            checked={value.autoRejectAfterMinutes > 0}
            change={(enabled) => change('autoRejectAfterMinutes', enabled ? 10 : 0)}
          />
        </label>
        {value.autoRejectAfterMinutes > 0 && (
          <label>
            {t('Decline after (minutes)')}
            <input
              type="number"
              min={1}
              max={1440}
              required
              value={value.autoRejectAfterMinutes}
              onChange={(e) => change('autoRejectAfterMinutes', Number(e.target.value))}
            />
          </label>
        )}
        <p className="hint">
          {t(
            'Only requests still awaiting acceptance expire. Accepted orders continue normally; active guest edits finish first.',
          )}
        </p>
        <label className="setting-toggle">
          <span>{t('Separate queue and preparation')}</span>
          <Switch
            label={t('Separate queue and preparation')}
            checked={value.detailedPreparation}
            change={(enabled) => change('detailedPreparation', enabled)}
          />
        </label>
        <p className="hint">
          {t(
            'POS orders are confirmed by the barista when submitted. Orders from the guest menu always follow the applicable acceptance rules, even when a team member is signed in.',
          )}
        </p>
      </section>
    </div>
  );
}

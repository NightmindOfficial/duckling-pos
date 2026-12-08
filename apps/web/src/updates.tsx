import { AppLogo } from './app-brand';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Download, RefreshCw } from 'lucide-react';
import type { UpdateStatus } from '@duckling/contracts';
import { api } from './api';
import { useLocale } from './i18n';
import { Modal } from './components';

export interface AdminUpdates {
  status?: UpdateStatus;
  error: boolean;
  check: () => void;
}

export function useAdminUpdates(enabled: boolean): AdminUpdates {
  const [status, setStatus] = useState<UpdateStatus>();
  const [error, setError] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const active = useRef(false),
    pending = useRef(false);
  const load = useCallback(async (manual = false) => {
    if (!active.current || pending.current) return;
    pending.current = true;
    clearTimeout(timer.current);
    let delay = 60000;
    try {
      const result = await api.request<UpdateStatus>(
        `/admin/updates${manual ? '/check' : ''}`,
        manual ? { method: 'POST' } : {},
      );
      if (!active.current) return;
      setStatus(result);
      setError(false);
      if (result.checking || (result.enabled && result.state === 'unchecked')) delay = 2000;
      else if (result.retryAfterSeconds) delay = Math.min(delay, result.retryAfterSeconds * 1000);
    } catch {
      if (active.current) setError(true);
    } finally {
      pending.current = false;
      if (active.current)
        timer.current = setTimeout(() => {
          void load();
        }, delay);
    }
  }, []);
  useEffect(() => {
    active.current = enabled;
    if (enabled) void load();
    return () => {
      active.current = false;
      clearTimeout(timer.current);
    };
  }, [enabled, load]);
  return {
    status,
    error,
    check: () => {
      void load(true);
    },
  };
}

function DockerUpdateInstructions() {
  const { t } = useLocale();
  return (
    <div className="update-instructions">
      <p>
        {t('Read the release notes, finish active orders and download a backup before updating.')}
      </p>
      <p>
        {t(
          'Pull and recreate the app in your existing Docker project. Keep its configuration and data volume.',
        )}
      </p>
      <pre>
        <code>{'docker compose pull app\ndocker compose up -d --wait app'}</code>
      </pre>
      <p className="muted">
        {t(
          'For local mode, add -f compose.local.yaml to both commands. The downloaded update.sh also supports a guarded update with --apply.',
        )}
      </p>
    </div>
  );
}

export function UpdateNotice({ updates: { status } }: { updates: AdminUpdates }) {
  const { t } = useLocale();
  const [details, setDetails] = useState(false);
  if (!status?.updateAvailable) return null;
  return (
    <>
      <aside className="update-notice" aria-label={t('Software update')}>
        <Download size={21} />
        <div>
          <strong>
            {t('Update available')}: v{status.latestVersion}
          </strong>
          <span>
            {t('Your installed version')}: v{status.currentVersion}
          </span>
        </div>
        <button type="button" className="secondary" onClick={() => setDetails(true)}>
          {t('View update')}
        </button>
      </aside>
      {details && (
        <Modal title={t('Software update')} onClose={() => setDetails(false)}>
          <p>
            v{status.currentVersion} → v{status.latestVersion}
          </p>
          <a
            className="update-release-link"
            href={status.releaseUrl!}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('Release notes')} <ArrowUpRight size={17} />
          </a>
          {status.distribution === 'docker' ? (
            <DockerUpdateInstructions />
          ) : (
            <p>{t('Update your source installation using the release notes.')}</p>
          )}
          {status.checkFailed && (
            <p className="muted">
              {t('The last check failed. Showing the most recent verified result.')}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}

export function UpdateSettings({ updates: { status, error, check } }: { updates: AdminUpdates }) {
  const { t, locale } = useLocale();
  const stateText = !status
    ? error
      ? 'Update status could not be loaded.'
      : 'Loading…'
    : status.checking
      ? 'Checking GitHub and GHCR…'
      : {
          disabled: 'Update checks are disabled on this server.',
          unconfigured:
            'Source installation: no update repository is configured. Official Docker releases configure this automatically.',
          unchecked: 'The first background check will start shortly.',
          current: 'No newer version is available in this channel.',
          available: 'A new version is ready to install.',
          publishing: 'A release is being published. Its channel image is not ready yet.',
          'no-release': 'There is no published release in this channel yet.',
          error: 'The update source is temporarily unavailable. The server will try again later.',
        }[status.state];
  return (
    <section className="update-panel" aria-label={t('Software update')}>
      <div className="update-panel-heading">
        <span className="update-panel-icon">
          <AppLogo size={40} decorative />
        </span>
        <div>
          <h3 className="software-update-title">{t('Software update')}</h3>
          <p className="muted">
            {t(
              'Update notices run in the background. Installation is started on your Docker host.',
            )}
          </p>
        </div>
      </div>
      {status && (
        <dl className="update-versions">
          <div>
            <dt>{t('Installed')}</dt>
            <dd>v{status.currentVersion}</dd>
          </div>
          <div>
            <dt>{t('Update channel')}</dt>
            <dd>{status.channel === 'stable' ? 'Stable' : 'Preview'}</dd>
          </div>
          {status.latestVersion && (
            <div>
              <dt>{t('Latest verified version')}</dt>
              <dd>v{status.latestVersion}</dd>
            </div>
          )}
        </dl>
      )}
      <p className="update-state" role="status">
        {status?.state === 'current' && !status.checking && <CheckCircle2 size={18} />}
        {t(stateText)}
      </p>
      {status?.checkedAt && (
        <p className="muted">
          {t('Last successful check')}: {new Date(status.checkedAt).toLocaleString(locale)}
        </p>
      )}
      {status?.enabled && (
        <>
          <div className="update-actions">
            <button
              type="button"
              className="secondary"
              onClick={check}
              disabled={status.checking || status.retryAfterSeconds > 0}
            >
              <RefreshCw size={17} className={status.checking ? 'update-spinning' : ''} />
              {t(status.checking ? 'Checking…' : 'Check for updates')}
            </button>
            {status.releaseUrl && (
              <a
                className="update-release-link"
                href={status.releaseUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('Release notes')} <ArrowUpRight size={17} />
              </a>
            )}
          </div>
          <p className="muted update-check-info">
            {t(
              'Checked hourly; manual checks are limited to once a minute. Only public release and image metadata are requested.',
            )}
          </p>
          {status.distribution === 'docker' && (
            <details>
              <summary>{t('How to install an update')}</summary>
              <DockerUpdateInstructions />
            </details>
          )}
        </>
      )}
    </section>
  );
}

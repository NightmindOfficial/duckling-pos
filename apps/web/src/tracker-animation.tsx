import { useEffect, useState } from 'react';
import type { Order } from '@duckling/contracts';
import { useLocale } from './i18n';

export function TrackerAnimation({
  status,
  order,
  showAnimation = true,
  showProgress = true,
  showEstimate = true,
  size = 180,
}: {
  status: string;
  order: Order;
  showAnimation?: boolean;
  showProgress?: boolean;
  showEstimate?: boolean;
  size?: number;
}) {
  const { t } = useLocale();
  const [now, setNow] = useState(Date.now());
  const seconds = order.preparationSeconds ?? 0;
  const started = order.preparationStartedAt;
  const timed = status === 'preparing' && seconds > 0 && !!started;
  useEffect(() => {
    if (!timed) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [timed, started]);
  const remaining = seconds - Math.max(0, Math.floor((now - Date.parse(started ?? '')) / 1000));
  const elapsed = Math.max(0, seconds - remaining);
  const progress = 0.1 + 0.9 * Math.exp((-3 * elapsed) / Math.max(1, seconds));
  const approximate =
    remaining > 0
      ? `~ ${Math.max(1, Math.ceil(remaining / 60))} ${t('min')}`
      : t('Preparation is continuing. Thank you for your patience.');
  if (!showAnimation && !(timed && (showProgress || showEstimate))) return null;
  return (
    <div className={`tracker-visual tracker-semantic-${status}`}>
      <div
        className="tracker-stage"
        style={{ width: size, height: size }}
        hidden={!showAnimation && !(timed && showProgress)}
      >
        {['pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled', 'rejected'].map(
          (s) => (
            <div key={s} className={`tracker-layer ${s === status ? 'visible' : ''}`}>
              {showAnimation && <StatusArt status={s} />}
            </div>
          ),
        )}
        {timed && showProgress && (
          <svg
            className={`preparation-ring ${remaining <= 0 ? 'ring-lingering' : ''}`}
            viewBox="0 0 140 140"
            role="progressbar"
            aria-label={t('Estimated preparation time')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((1 - progress) * 100)}
            aria-valuetext={approximate}
          >
            <circle cx="70" cy="70" r="66" className="ring-track" />
            <circle
              cx="70"
              cy="70"
              r="66"
              className="ring-value"
              strokeDasharray={2 * Math.PI * 66}
              strokeDashoffset={2 * Math.PI * 66 * (1 - progress)}
            />
          </svg>
        )}
      </div>
      {timed && showEstimate && (
        <p className="preparation-countdown" role="timer">
          {approximate}
        </p>
      )}
    </div>
  );
}

function StatusArt({ status }: { status: string }) {
  const failed = ['cancelled', 'rejected'].includes(status);
  return (
    <div className={`tracker-art tracker-art-${status}`} aria-hidden="true">
      <svg viewBox="0 0 120 120" fill="none">
        {status === 'pending' || status === 'accepted' ? (
          <>
            <circle
              className="clock-orbit"
              cx="60"
              cy="58"
              r="31"
              stroke="currentColor"
              strokeWidth="3"
              strokeDasharray="3 7"
            />
            <circle cx="60" cy="58" r="23" fill="currentColor" opacity=".08" />
            <path
              className="clock-hand"
              d="M60 42v16l11 7"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="60" cy="58" r="3" fill="currentColor" />
            <g className="waiting-dots" fill="currentColor">
              <circle cx="45" cy="101" r="3" />
              <circle cx="60" cy="101" r="3" />
              <circle cx="75" cy="101" r="3" />
            </g>
          </>
        ) : failed ? (
          <>
            <circle cx="60" cy="60" r="34" stroke="currentColor" strokeWidth="3" opacity=".25" />
            <g className="cancel-mark">
              <path
                d={status === 'rejected' ? 'M47 47l26 26m0-26L47 73' : 'M36 36l48 48'}
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
              />
              {status === 'cancelled' && (
                <circle cx="60" cy="60" r="25" stroke="currentColor" strokeWidth="3" />
              )}
            </g>
          </>
        ) : status === 'preparing' ? (
          <>
            <ellipse cx="59" cy="91" rx="37" ry="5" fill="currentColor" opacity=".1" />
            <path d="M29 50h57l-4 29c-2 18-45 18-49 0z" fill="currentColor" opacity=".16" />
            <path
              d="M29 50h57l-4 29c-2 18-45 18-49 0zM86 56h8c15 0 13 22-9 22"
              stroke="currentColor"
              strokeWidth="3"
            />
            <g className="steam" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M45 39c-9-11 9-13 0-24" />
              <path d="M59 37c-9-11 9-13 0-24" />
              <path d="M73 39c-9-11 9-13 0-24" />
            </g>
            <path
              className="coffee-heart"
              d="M58 70c-15-14-19 5 0 14 20-9 15-28 0-14z"
              fill="currentColor"
            />
          </>
        ) : (
          <>
            <circle cx="60" cy="60" r="34" fill="currentColor" opacity=".12" />
            <path
              className="ready-check"
              d="m40 60 13 14 28-29"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {status === 'ready' && (
              <g
                className="ready-sparkles"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path d="M20 27v8m-4-4h8M94 18v8m-4-4h8M99 85v8m-4-4h8" />
              </g>
            )}
          </>
        )}
      </svg>
    </div>
  );
}

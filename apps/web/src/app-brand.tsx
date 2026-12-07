import { useEffect, useState, type ReactNode } from 'react';
import { useLocale } from './i18n';

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return reduced;
}

export function AppLogo({
  size = 40,
  decorative = false,
}: {
  size?: number;
  decorative?: boolean;
}) {
  return (
    <img
      className="app-logo"
      src="/branding/logo.svg"
      alt={decorative ? '' : 'Duckling POS'}
      width={size}
      height={size}
    />
  );
}

export function AppLoading({ size = 80 }: { size?: number }) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  const reduced = useReducedMotion();
  return (
    <div className="app-loading" role="status" aria-label={t('Loading…')}>
      {failed || reduced ? (
        <AppLogo size={size} />
      ) : (
        <video
          className="app-motion"
          width={size}
          height={size}
          src="/branding/loading.mp4"
          poster="/branding/logo-512.png"
          autoPlay
          muted
          loop
          playsInline
          aria-hidden="true"
          onError={() => setFailed(true)}
        />
      )}
      <span className="sr-only">{t('Loading…')}</span>
    </div>
  );
}

export function AppStartup({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [stage, setStage] = useState<'playing' | 'fading' | 'done'>(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'done' : 'playing',
  );
  useEffect(() => {
    if (reduced) {
      setStage('done');
      return;
    }
    if (stage === 'done') return;
    const timer = setTimeout(
      () => setStage(stage === 'playing' ? 'fading' : 'done'),
      stage === 'playing' ? 1400 : 180,
    );
    return () => clearTimeout(timer);
  }, [stage, reduced]);
  return (
    <>
      <div className="app-startup-content" inert={stage !== 'done' ? true : undefined}>
        {children}
      </div>
      {stage !== 'done' && (
        <div
          className={`app-startup ${stage === 'fading' ? 'is-fading' : ''}`}
          aria-label="Duckling POS"
          onClick={() => setStage('fading')}
        >
          <video
            src="/branding/intro.mp4"
            poster="/branding/logo-512.png"
            autoPlay
            muted
            playsInline
            onEnded={() => setStage('fading')}
            onError={() => setStage('fading')}
          />
        </div>
      )}
    </>
  );
}

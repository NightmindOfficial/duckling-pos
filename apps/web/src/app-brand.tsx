import { useEffect, useState } from 'react';
import { useLocale } from './i18n';

let loadingAnimation: string | undefined;
let cachingAnimation: Promise<void> | undefined;
/** Keep the small loading clip in memory so an outage cannot prevent it from playing. */
export function cacheLoadingAnimation(): Promise<void> {
  if (loadingAnimation || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    return Promise.resolve();
  return (cachingAnimation ??= (async () => {
    const warmed = await window.ducklingBoot?.loadingAnimation;
    if (warmed) {
      loadingAnimation = warmed;
      return;
    }
    const response = await fetch('/branding/loading.mp4', { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error('Loading animation unavailable');
    loadingAnimation = URL.createObjectURL(await response.blob());
  })()
    .catch(() => {})
    .finally(() => {
      cachingAnimation = undefined;
    }));
}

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
  const [source, setSource] = useState(loadingAnimation);
  const reduced = useReducedMotion();
  useEffect(() => {
    let active = true;
    if (!reduced)
      void cacheLoadingAnimation().then(() => {
        if (active) setSource(loadingAnimation);
      });
    return () => {
      active = false;
    };
  }, [reduced]);
  return (
    <div className="app-loading" role="status" aria-label={t('Loading…')}>
      {failed || reduced || !source ? (
        <AppLogo size={size} />
      ) : (
        <video
          className="app-motion"
          width={size}
          height={size}
          src={source}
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

export function useStartupReady(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => window.ducklingBoot?.ready());
    return () => cancelAnimationFrame(frame);
  }, [ready]);
}

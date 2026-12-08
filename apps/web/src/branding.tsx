import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { contrastText, defaultSettings } from '@duckling/contracts/defaults';
import type { Settings } from '@duckling/contracts';
import { api } from './api';
import { isPageRoute } from '@duckling/contracts/routes';
import { useLocation } from 'react-router-dom';
import { AppLoading, useStartupReady } from './app-brand';
import { useLocale } from './i18n';

const BrandingContext = createContext(defaultSettings);
const BrandingStatus = createContext({ ready: false, error: false, retry: () => {} });
export function applyBranding(settings: Settings) {
  window.dispatchEvent(new CustomEvent('duckling-branding', { detail: settings }));
}
export function BrandingProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [settings, setSettings] = useState(defaultSettings);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(false),
    [attempt, setAttempt] = useState(0);
  const updateSettings = (next: Settings) =>
    setSettings((previous) =>
      JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
    );
  useEffect(() => {
    let active = true;
    const refresh = () =>
      void api
        .info()
        .then((info) => {
          if (active) {
            updateSettings(info.settings);
            setReady(true);
            setError(false);
          }
        })
        .catch(() => {
          if (active) setError(true);
        });
    const update = (event: Event) => {
      updateSettings((event as CustomEvent<Settings>).detail);
      setReady(true);
      setError(false);
    };
    refresh();
    window.addEventListener('duckling-branding', update);
    window.addEventListener('focus', refresh);
    window.addEventListener('duckling-reconnected', refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('duckling-branding', update);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('duckling-reconnected', refresh);
    };
  }, [attempt]);
  useLayoutEffect(() => {
    if (!ready) return;
    document.documentElement.style.setProperty('--green', settings.accentColor);
    document.documentElement.style.setProperty(
      '--accent-ink',
      contrastText(settings.accentColor) === '#ffffff' ? settings.accentColor : '#183c33',
    );
    document.documentElement.style.setProperty('--accent-text', contrastText(settings.accentColor));
    document.documentElement.style.setProperty(
      '--mint',
      `color-mix(in srgb, ${settings.accentColor} 10%, #faf8f2)`,
    );
    const area = !isPageRoute(pathname)
      ? '404'
      : /^\/(admin|login|setup)(\/|$)/.test(pathname)
        ? 'Admin Interface'
        : 'Bestellungen';
    document.title = `${area} · ${settings.name}`;
    let favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!favicon) {
      favicon = document.createElement('link');
      favicon.rel = 'icon';
      document.head.append(favicon);
    }
    favicon.removeAttribute('type');
    favicon.href = settings.smallLogo || '/branding/logo.svg';
  }, [settings, pathname, ready]);
  return (
    <BrandingContext.Provider value={settings}>
      <BrandingStatus.Provider value={{ ready, error, retry: () => setAttempt((n) => n + 1) }}>
        {children}
      </BrandingStatus.Provider>
    </BrandingContext.Provider>
  );
}
export const useBranding = () => useContext(BrandingContext);

/** Mount pages only once their venue settings are available. */
export function BrandingReady({ children }: { children: ReactNode }) {
  const { ready, error, retry } = useContext(BrandingStatus);
  const { t } = useLocale();
  useStartupReady(!ready && error);
  if (ready) return children;
  return (
    <main className="access-page" aria-busy={!error}>
      {error ? (
        <section className="access-card" role="alert">
          <h1>{t('The page could not be loaded.')}</h1>
          <button className="primary" onClick={retry}>
            {t('Try again')}
          </button>
        </section>
      ) : (
        <AppLoading />
      )}
    </main>
  );
}

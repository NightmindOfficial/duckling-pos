import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { contrastText, defaultSettings } from '@duckling/contracts/defaults';
import type { Settings } from '@duckling/contracts';
import { api } from './api';
import { isPageRoute } from '@duckling/contracts/routes';
import { useLocation } from 'react-router-dom';

const BrandingContext = createContext(defaultSettings);
export function applyBranding(settings: Settings) {
  window.dispatchEvent(new CustomEvent('duckling-branding', { detail: settings }));
}
export function BrandingProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [settings, setSettings] = useState(defaultSettings);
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
          if (active) updateSettings(info.settings);
        })
        .catch(() => {});
    const update = (event: Event) => updateSettings((event as CustomEvent<Settings>).detail);
    refresh();
    window.addEventListener('duckling-branding', update);
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('duckling-branding', update);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  useEffect(() => {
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
  }, [settings, pathname]);
  return <BrandingContext.Provider value={settings}>{children}</BrandingContext.Provider>;
}
export const useBranding = () => useContext(BrandingContext);

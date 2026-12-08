import { Brand, Footer, Language } from './components';
import { useStartupReady } from './app-brand';
import { useBranding } from './branding';
import { NotFoundPlaceholder, defaultNotFound } from './guest-placeholders';

export function NotFound() {
  const settings = useBranding();
  useStartupReady(true);
  return (
    <main className="not-found-page">
      <header>
        <Brand showFallbackIcon={false} />
        <Language />
      </header>
      <NotFoundPlaceholder
        value={settings.appearance.guest.placeholders.notFound ?? defaultNotFound}
      />
      <Footer />
    </main>
  );
}

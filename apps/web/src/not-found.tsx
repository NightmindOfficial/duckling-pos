import { Coffee, Sparkles, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand, Footer, Language } from './components';
import { useLocale } from './i18n';
import { useStartupReady } from './app-brand';

export function NotFound() {
  const { t } = useLocale();
  useStartupReady(true);
  return (
    <main className="not-found-page">
      <header>
        <Brand />
        <Language />
      </header>
      <section className="not-found-content">
        <div className="not-found-art" aria-hidden="true">
          <span>404</span>
          <Coffee size={76} strokeWidth={1.5} />
          <Sparkles size={26} />
        </div>
        <p className="eyebrow">404 · {t('Page not found')}</p>
        <h1>{t('Nothing brewing here.')}</h1>
        <p>{t('This page does not exist, or the link is no longer up to date.')}</p>
        <Link className="primary" to="/">
          {t('Back to menu')}
          <ArrowRight size={19} />
        </Link>
      </section>
      <Footer />
    </main>
  );
}

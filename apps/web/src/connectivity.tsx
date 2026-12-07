import { useEffect, useRef, useState } from 'react';
import { WifiOff, CheckCircle2 } from 'lucide-react';
import { useLocale } from './i18n';
import { connection } from './connection-state';
import { AppLoading, cacheLoadingAnimation } from './app-brand';

export function ConnectionDialog() {
  const { t } = useLocale();
  const [{ online, exhausted }, setConnection] = useState({
      online: connection.online,
      exhausted: connection.exhausted,
    }),
    [restored, setRestored] = useState(false),
    [closing, setClosing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    previous = useRef(connection.online);
  useEffect(() => {
    const unsubscribe = connection.subscribe((online) =>
      setConnection({ online, exhausted: connection.exhausted }),
    );
    connection.start();
    void cacheLoadingAnimation();
    const warmAnimation = () => {
      void cacheLoadingAnimation();
    };
    window.addEventListener('duckling-reconnected', warmAnimation);
    const probe = () => connection.check();
    for (const event of ['offline', 'online', 'focus']) window.addEventListener(event, probe);
    return () => {
      unsubscribe();
      connection.stop();
      window.removeEventListener('duckling-reconnected', warmAnimation);
      for (const event of ['offline', 'online', 'focus']) window.removeEventListener(event, probe);
    };
  }, []);
  useEffect(() => {
    let closeTimer: ReturnType<typeof setTimeout> | undefined,
      toastTimer: ReturnType<typeof setTimeout> | undefined;
    if (!online) {
      setClosing(false);
      setRestored(false);
      if (!dialog.current?.open) dialog.current?.showModal();
    } else if (!previous.current) {
      setClosing(true);
      setRestored(true);
      closeTimer = setTimeout(() => dialog.current?.close(), 260);
      toastTimer = setTimeout(() => setRestored(false), 4500);
    }
    previous.current = online;
    return () => {
      clearTimeout(closeTimer);
      clearTimeout(toastTimer);
    };
  }, [online]);
  return (
    <>
      <dialog
        ref={dialog}
        className={`connection-dialog connection-sheet ${closing ? 'sheet-closing' : ''}`}
        aria-labelledby="connection-title"
        onCancel={(event) => event.preventDefault()}
      >
        <div className="connection-sheet-content">
          <div className="connection-emblem">
            {!online && (exhausted ? <WifiOff size={56} /> : <AppLoading size={160} />)}
          </div>
          <div>
            <h2 id="connection-title">{t('Connection interrupted')}</h2>
            <p>
              {t(
                exhausted
                  ? 'We could not reconnect. Please reload the page to try again.'
                  : 'We are reconnecting. Your entries will stay in place.',
              )}
            </p>
            {exhausted ? (
              <button
                className="primary connection-reload"
                onClick={() => window.location.reload()}
              >
                {t('Reload page')}
              </button>
            ) : (
              <div className="connection-retry-status" role="status">
                <span className="retry-dot" />
                {t('Waiting for the server')}
              </div>
            )}
          </div>
        </div>
      </dialog>
      {restored && (
        <div className="connection-restored-toast" role="status">
          <CheckCircle2 size={25} />
          <div>
            <strong>{t('Connection restored')}</strong>
            <span>{t('You can continue.')}</span>
          </div>
          <i aria-hidden="true" />
        </div>
      )}
    </>
  );
}

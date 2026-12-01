import { useEffect, useRef, useState } from 'react';
import { WifiOff, CheckCircle2 } from 'lucide-react';
import { useLocale } from './i18n';
import { connection } from './connection-state';

export function ConnectionDialog() {
  const { t } = useLocale();
  const [online, setOnline] = useState(connection.online),
    [restored, setRestored] = useState(false),
    [closing, setClosing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    previous = useRef(connection.online);
  useEffect(() => {
    const unsubscribe = connection.subscribe(setOnline);
    connection.start();
    const probe = () => connection.check();
    for (const event of ['offline', 'online', 'focus']) window.addEventListener(event, probe);
    return () => {
      unsubscribe();
      connection.stop();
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
        <div className="sheet-handle" aria-hidden="true" />
        <div className="connection-sheet-content">
          <div className="connection-emblem">
            <WifiOff size={28} />
            <span className="connection-orbit" aria-hidden="true" />
          </div>
          <div>
            <h2 id="connection-title">{t('Connection interrupted')}</h2>
            <p>
              {t(
                'We retry every four seconds. Keep this window open; your current entries are safe here.',
              )}
            </p>
            <div className="connection-retry-status" role="status">
              <span className="retry-dot" />
              {t('Waiting for the server')}
            </div>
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

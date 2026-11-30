import { useEffect, useRef, useState } from 'react';
import { useLocale } from './i18n';

import { connection } from './connection-state';

export function ConnectionDialog() {
  const { t } = useLocale();
  const [online, setOnline] = useState(connection.online);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const unsubscribe = connection.subscribe(setOnline);
    connection.start();
    const probe = () => connection.check();
    window.addEventListener('offline', probe);
    window.addEventListener('online', probe);
    window.addEventListener('focus', probe);
    return () => {
      unsubscribe();
      connection.stop();
      window.removeEventListener('offline', probe);
      window.removeEventListener('online', probe);
      window.removeEventListener('focus', probe);
    };
  }, []);
  useEffect(() => {
    if (!online && !dialog.current?.open) dialog.current?.showModal();
    if (online && dialog.current?.open) dialog.current.close();
  }, [online]);
  return (
    <dialog
      ref={dialog}
      className="connection-dialog"
      aria-labelledby="connection-title"
      onCancel={(event) => event.preventDefault()}
    >
      <div className="connection-spinner" aria-hidden="true" />
      <h2 id="connection-title">{t('Connection interrupted')}</h2>
      <p>
        {t(
          'The server is currently unreachable. We are reconnecting automatically. Please keep this window open; your current entries will stay here.',
        )}
      </p>
      <span role="status">{t('Reconnecting…')}</span>
    </dialog>
  );
}

import { useEffect } from 'react';
import { api } from './api';

const key = 'duckling.guestActivity';
const idleMs = 10 * 60000;

/** Background refreshes do not count as guest activity. Tabs share real interactions. */
export function useGuestActivity(enabled: boolean, expired: () => void) {
  useEffect(() => {
    if (!enabled) return;
    let stopped = false,
      sent = 0,
      trailing: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      if (stopped || Date.now() - Number(localStorage.getItem(key)) < idleMs) return;
      stopped = true;
      localStorage.removeItem('duckling.cart');
      expired();
    };
    const send = () => {
      sent = Date.now();
      void api.request('/session/activity', { method: 'POST' }).catch(check);
    };
    const activity = () => {
      if (stopped) return;
      check();
      if (stopped) return;
      localStorage.setItem(key, String(Date.now()));
      clearTimeout(trailing);
      if (Date.now() - sent >= 20000) send();
      else trailing = setTimeout(send, 1000);
    };
    localStorage.setItem(key, String(Date.now()));
    send();
    const timer = setInterval(check, 1000);
    window.addEventListener('pointerdown', activity);
    window.addEventListener('keydown', activity);
    window.addEventListener('focus', check);
    return () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(trailing);
      window.removeEventListener('pointerdown', activity);
      window.removeEventListener('keydown', activity);
      window.removeEventListener('focus', check);
    };
  }, [enabled, expired]);
}

import { useEffect, useRef, useState } from 'react';
import { Delete, ArrowRight } from 'lucide-react';
import type { Session } from '@duckling/contracts';
import { api, errorMessage } from './lib';
import { ErrorBox } from './components';
import { useLocale } from './i18n';

export function PinDigits({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const { t } = useLocale();
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  function change(index: number, text: string) {
    const digits = text.replace(/\D/g, '');
    const next = value.padEnd(6, ' ').split('');
    next[index] = digits.slice(-1) || ' ';
    onChange(next.join('').trimEnd());
    if (digits && index < 5) refs.current[index + 1]?.focus();
  }
  return (
    <div className="pin-digits" role="group" aria-label={t('Your 6-digit PIN')}>
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus={i === 0}
          maxLength={1}
          disabled={disabled}
          aria-label={`${t('PIN digit')} ${i + 1}`}
          value={value[i] === ' ' ? '' : (value[i] ?? '')}
          onChange={(e) => change(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && (!value[i] || value[i] === ' ') && i > 0) {
              e.preventDefault();
              change(i - 1, '');
              refs.current[i - 1]?.focus();
            }
            if (e.key === 'ArrowLeft') refs.current[Math.max(0, i - 1)]?.focus();
            if (e.key === 'ArrowRight') refs.current[Math.min(5, i + 1)]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            onChange(digits);
            refs.current[Math.min(5, digits.length)]?.focus();
          }}
        />
      ))}
    </div>
  );
}

export function PinLogin({ onSuccess }: { onSuccess: (session: Session) => void }) {
  const { t } = useLocale();
  const [pin, setPin] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const submitting = useRef(false);
  useEffect(() => {
    if (/^\d{6}$/.test(pin)) void submit();
  }, [pin]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        busy ||
        document.querySelector('.connection-dialog[open]') ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.target instanceof HTMLInputElement
      )
        return;
      if (/^\d$/.test(event.key)) {
        event.preventDefault();
        setPin((value) => (value + event.key).slice(0, 6));
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        setPin((value) => value.slice(0, -1));
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [busy]);
  async function submit() {
    if (submitting.current || !/^\d{6}$/.test(pin)) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      onSuccess(await api.loginPin(pin));
    } catch (e) {
      setError(errorMessage(e));
      setPin('');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      className="pin-login"
      onSubmit={(e) => {
        e.preventDefault();
        if (/^\d{6}$/.test(pin) && !busy) void submit();
      }}
    >
      <p className="pin-label">{t('Your 6-digit PIN')}</p>
      <PinDigits value={pin} onChange={setPin} disabled={busy} />
      <div className="pin-keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'delete'].map((key) => (
          <button
            type="button"
            key={key}
            disabled={busy}
            aria-label={key === 'clear' ? t('Clear') : key === 'delete' ? t('Delete digit') : key}
            onClick={() =>
              setPin((v) =>
                key === 'clear' ? '' : key === 'delete' ? v.slice(0, -1) : (v + key).slice(0, 6),
              )
            }
          >
            {key === 'clear' ? 'C' : key === 'delete' ? <Delete size={22} /> : key}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />
      <button className="primary full" disabled={busy || !/^\d{6}$/.test(pin)}>
        {t(busy ? 'Loading…' : 'Sign in')}
        <ArrowRight size={18} />
      </button>
      <p className="hint">{t('Set up your personal PIN in Administration → Team.')}</p>
    </form>
  );
}

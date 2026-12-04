import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useLocale } from './i18n';

export function TrackerSound({ status, token }: { status: string; token: string }) {
  const { t } = useLocale();
  const [enabled, setEnabled] = useState(
    () => localStorage.getItem('duckling.trackerSound') !== 'off',
  );
  const [unlocked, setUnlocked] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const current = useRef(status);
  current.current = status;
  const last = useRef(0);
  const active = useRef(enabled);
  active.current = enabled;
  const ring = () => {
    const context = audio.current;
    if (
      !active.current ||
      current.current !== 'ready' ||
      !context ||
      context.state !== 'running' ||
      Date.now() - last.current < 2000
    )
      return;
    last.current = Date.now();
    [783.99, 987.77, 1174.66].forEach((frequency, index) => {
      const tone = context.createOscillator(),
        gain = context.createGain(),
        at = context.currentTime + index * 0.25;
      tone.frequency.value = frequency;
      tone.type = 'sine';
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.2, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
      tone.connect(gain);
      gain.connect(context.destination);
      tone.start(at);
      tone.stop(at + 0.42);
    });
  };
  const unlock = async () => {
    if (!enabled) return;
    try {
      const context = (audio.current ??= new AudioContext());
      context.onstatechange = () => {
        if (audio.current === context) setUnlocked(context.state === 'running');
      };
      await context.resume();
      if (audio.current === context) {
        setUnlocked(context.state === 'running');
        ring();
      }
    } catch {
      setUnlocked(false);
    }
  };
  useEffect(() => {
    if (!enabled || unlocked) return;
    const gesture = () => void unlock();
    window.addEventListener('pointerdown', gesture);
    window.addEventListener('keydown', gesture);
    if (navigator.userActivation?.hasBeenActive) void unlock();
    return () => {
      window.removeEventListener('pointerdown', gesture);
      window.removeEventListener('keydown', gesture);
    };
  }, [enabled, unlocked]);
  useEffect(() => {
    if (!enabled || status !== 'ready') return;
    ring();
    const timer = setInterval(ring, 25000);
    return () => clearInterval(timer);
  }, [status, token, enabled, unlocked]);
  useEffect(
    () => () => {
      const context = audio.current;
      audio.current = null;
      void context?.close().catch(() => {});
    },
    [],
  );
  return (
    <button
      className="text-button tracker-sound"
      aria-pressed={enabled && unlocked}
      onClick={() => {
        if (enabled && unlocked) {
          setEnabled(false);
          localStorage.setItem('duckling.trackerSound', 'off');
        } else {
          setEnabled(true);
          active.current = true;
          localStorage.setItem('duckling.trackerSound', 'on');
          try {
            audio.current ??= new AudioContext();
            void audio.current
              .resume()
              .then(() => {
                setUnlocked(audio.current?.state === 'running');
                ring();
              })
              .catch(() => setUnlocked(false));
          } catch {
            setUnlocked(false);
          }
        }
      }}
    >
      {enabled && unlocked ? <Volume2 size={17} /> : <VolumeX size={17} />}{' '}
      {t(enabled && unlocked ? 'Pickup notification sound on' : 'Enable pickup notification sound')}
    </button>
  );
}

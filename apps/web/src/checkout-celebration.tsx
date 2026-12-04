import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Order, Settings } from '@duckling/contracts';
import { OrderSuccess } from './order-success';

type Success = Settings['appearance']['tracker']['success'];
const CelebrationContext = createContext<
  (order: Order, token: string, appearance: Success) => void
>(() => {});

/** Keep the overlay mounted across navigation, until live tracking has rendered underneath. */
export function CheckoutCelebration({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [current, setCurrent] = useState<{ order: Order; token: string; appearance: Success }>();
  const [phase, setPhase] = useState<'playing' | 'handoff' | 'leaving'>('playing');
  const finishing = useRef(false);
  useEffect(() => {
    if (!current || phase !== 'handoff') return;
    const ready = (event: Event) => {
      if ((event as CustomEvent<string>).detail === current.token) setPhase('leaving');
    };
    window.addEventListener('duckling-tracking-ready', ready);
    const fallback = setTimeout(() => setPhase('leaving'), 1500);
    return () => {
      clearTimeout(fallback);
      window.removeEventListener('duckling-tracking-ready', ready);
    };
  }, [current, phase]);
  useEffect(() => {
    if (phase !== 'leaving') return;
    const timer = setTimeout(
      () => setCurrent(undefined),
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450,
    );
    return () => clearTimeout(timer);
  }, [phase]);
  const finish = () => {
    if (!current || finishing.current) return;
    finishing.current = true;
    setPhase('handoff');
    navigate(`/track#${current.token}`);
  };
  return (
    <CelebrationContext.Provider
      value={(order, token, appearance) => {
        if (!appearance.enabled) {
          navigate(`/track#${token}`);
          return;
        }
        finishing.current = false;
        setPhase('playing');
        setCurrent({ order, token, appearance });
      }}
    >
      <div className="app-surface" inert={current ? true : undefined}>
        {children}
      </div>
      {current && (
        <OrderSuccess
          order={current.order}
          appearance={current.appearance}
          leaving={phase === 'leaving'}
          continueToTracking={finish}
        />
      )}
    </CelebrationContext.Provider>
  );
}
export const useCheckoutCelebration = () => useContext(CelebrationContext);

import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => undefined;

function subscribeEverySecond(callback: () => void): () => void {
  const timer = setInterval(callback, 1000);
  return () => clearInterval(timer);
}

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

/** Segundo actual (epoch), actualizado cada segundo solo mientras `active` es true. */
export function useClock(active: boolean): number {
  return useSyncExternalStore(active ? subscribeEverySecond : noopSubscribe, nowSeconds, () => 0);
}

/** Segundos que faltan para `untilMs` (0 si ya paso o es null). Re-renderiza cada segundo. */
export function useCountdown(untilMs: number | null): number {
  const now = useClock(untilMs !== null);
  return untilMs === null ? 0 : Math.max(0, Math.ceil(untilMs / 1000 - now));
}

import { useSyncExternalStore } from 'react';

const subscribe = () => () => undefined;

/** `false` en el servidor y durante la hidratacion; `true` despues. Evita actuar sobre el snapshot del servidor. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

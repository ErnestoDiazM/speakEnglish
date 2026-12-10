import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

/** `local` persiste entre visitas; `session` solo vive mientras la pestana siga abierta. */
export type PreferenceStorage = 'local' | 'session';

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  window.addEventListener('storage', callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', callback);
  };
}

function area(storage: PreferenceStorage): Storage {
  return storage === 'session' ? window.sessionStorage : window.localStorage;
}

function read(key: string, storage: PreferenceStorage): string | null {
  try {
    return area(storage).getItem(key);
  } catch {
    return null;
  }
}

/**
 * Preferencia de UI en localStorage (o sessionStorage con `storage: 'session'`). Solo cliente: en el
 * servidor devuelve `fallback`. El tercer valor borra la clave.
 */
export function useStoredPreference<T extends string>(
  key: string,
  fallback: T,
  isValid: (value: string) => value is T,
  storage: PreferenceStorage = 'local',
): [T, (value: T) => void, () => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key, storage),
    () => null,
  );
  const set = useCallback(
    (value: T) => {
      try {
        area(storage).setItem(key, value);
      } catch {
        // Modo privado o almacenamiento bloqueado: la preferencia vive solo esta sesion.
      }
      listeners.forEach((listener) => listener());
    },
    [key, storage],
  );
  const clear = useCallback(() => {
    try {
      area(storage).removeItem(key);
    } catch {
      // Sin almacenamiento no hay nada que borrar.
    }
    listeners.forEach((listener) => listener());
  }, [key, storage]);
  return [raw !== null && isValid(raw) ? raw : fallback, set, clear];
}

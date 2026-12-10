import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  window.addEventListener('storage', callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', callback);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Preferencia de UI en localStorage (solo cliente; en el servidor devuelve `fallback`). */
export function useStoredPreference<T extends string>(
  key: string,
  fallback: T,
  isValid: (value: string) => value is T,
): [T, (value: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const set = useCallback(
    (value: T) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Modo privado o almacenamiento bloqueado: la preferencia vive solo esta sesion.
      }
      listeners.forEach((listener) => listener());
    },
    [key],
  );
  return [raw !== null && isValid(raw) ? raw : fallback, set];
}

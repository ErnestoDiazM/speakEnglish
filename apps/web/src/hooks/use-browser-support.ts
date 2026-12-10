import { useSyncExternalStore } from 'react';

const subscribe = () => () => undefined;

/**
 * Detecta una capacidad del navegador sin romper la hidratacion: en el servidor es `false` y en
 * el cliente se evalua `check` (que debe ser barata y estable).
 */
export function useBrowserSupport(check: () => boolean): boolean {
  return useSyncExternalStore(subscribe, check, () => false);
}

export const hasSpeechSynthesis = (): boolean =>
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  'SpeechSynthesisUtterance' in window;

export const hasMediaRecorder = (): boolean =>
  typeof window !== 'undefined' &&
  typeof MediaRecorder !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia);

import {
  CONSENT_KEY,
  CONSENT_VERSION,
  SAVE_TEXT_KEY,
  SAVE_TEXT_ON,
  isConsentCurrent,
  isSaveTextOn,
} from '@/lib/consent';
import { useStoredPreference } from './use-stored-preference';

type ConsentValue = typeof CONSENT_VERSION | '';
type SaveTextValue = typeof SAVE_TEXT_ON | '';

const isConsentValue = (value: string): value is ConsentValue => isConsentCurrent(value);
const isSaveTextValue = (value: string): value is SaveTextValue => isSaveTextOn(value);

/** Consentimiento guardado (localStorage). Sin leer aun o con version antigua: `granted = false`. */
export function useConsent() {
  const [value, set, clear] = useStoredPreference<ConsentValue>(
    CONSENT_KEY,
    '',
    isConsentValue,
    'local',
  );
  return {
    granted: value !== '',
    grant: () => set(CONSENT_VERSION),
    withdraw: clear,
  };
}

/** Eleccion de guardar frases (sessionStorage): solo se escribe al pulsar "Empezar". */
export function useSaveTextChoice() {
  const [value, set, clear] = useStoredPreference<SaveTextValue>(
    SAVE_TEXT_KEY,
    '',
    isSaveTextValue,
    'session',
  );
  return { saveText: value !== '', save: () => set(SAVE_TEXT_ON), clear };
}

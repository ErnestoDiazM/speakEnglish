/**
 * Consentimiento para enviar voz y texto a proveedores de IA, y eleccion de guardar las frases
 * (ADR 0006). Solo claves y reglas puras: el acceso al almacenamiento lo hacen los hooks.
 */

/** Sube el numero cuando cambie la politica en algo que afecte lo aceptado: se vuelve a pedir. */
export const CONSENT_VERSION = '1';

/** localStorage: valor = version aceptada. Recuerdo funcional, no dato personal. */
export const CONSENT_KEY = 'speak.consent';

/** sessionStorage: '1' si el alumno activo guardar sus frases. Nunca por URL ni en localStorage. */
export const SAVE_TEXT_KEY = 'speak.save-text';
export const SAVE_TEXT_ON = '1';

/** El valor guardado es el de la version vigente (una version antigua o basura no cuenta). */
export function isConsentCurrent(
  value: string | null | undefined,
): value is typeof CONSENT_VERSION {
  return value === CONSENT_VERSION;
}

export const isSaveTextOn = (value: string | null | undefined): value is typeof SAVE_TEXT_ON =>
  value === SAVE_TEXT_ON;

/**
 * Retira el consentimiento guardado. Devuelve `true` si habia uno vigente. Con el almacenamiento
 * bloqueado no hay nada guardado, asi que tampoco hay nada que retirar.
 */
export function withdrawConsent(storage: Pick<Storage, 'getItem' | 'removeItem'>): boolean {
  try {
    const had = isConsentCurrent(storage.getItem(CONSENT_KEY));
    storage.removeItem(CONSENT_KEY);
    return had;
  } catch {
    return false;
  }
}

/**
 * Si esta practica guarda frases en el servidor: hace falta consentimiento, haber activado la
 * casilla al pulsar "Empezar" y no haber entrado por la charla de ejemplo (que nunca guarda).
 */
export const shouldPersistSession = (choice: {
  granted: boolean;
  saveText: boolean;
  demoRequested: boolean;
}): boolean => choice.granted && choice.saveText && !choice.demoRequested;

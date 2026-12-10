import { describe, expect, it } from 'vitest';
import {
  CONSENT_KEY,
  CONSENT_VERSION,
  SAVE_TEXT_ON,
  isConsentCurrent,
  isSaveTextOn,
  shouldPersistSession,
  withdrawConsent,
} from './consent';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => void data.delete(key),
  };
}

describe('isConsentCurrent', () => {
  it('acepta solo la version vigente', () => {
    expect(isConsentCurrent(CONSENT_VERSION)).toBe(true);
  });

  it('una version antigua, vacia o desconocida obliga a pedir de nuevo', () => {
    const old = String(Number(CONSENT_VERSION) - 1);
    expect(isConsentCurrent(old)).toBe(false);
    expect(isConsentCurrent('')).toBe(false);
    expect(isConsentCurrent('true')).toBe(false);
    expect(isConsentCurrent(null)).toBe(false);
    expect(isConsentCurrent(undefined)).toBe(false);
  });
});

describe('isSaveTextOn', () => {
  it('solo "1" activa el guardado', () => {
    expect(isSaveTextOn(SAVE_TEXT_ON)).toBe(true);
    expect(isSaveTextOn('true')).toBe(false);
    expect(isSaveTextOn(null)).toBe(false);
  });
});

describe('withdrawConsent', () => {
  it('borra la clave y avisa que habia consentimiento', () => {
    const storage = fakeStorage({ [CONSENT_KEY]: CONSENT_VERSION });
    expect(withdrawConsent(storage)).toBe(true);
    expect(storage.data.has(CONSENT_KEY)).toBe(false);
  });

  it('sin consentimiento guardado devuelve false', () => {
    expect(withdrawConsent(fakeStorage())).toBe(false);
  });

  it('un consentimiento de version antigua se borra pero no cuenta como vigente', () => {
    const storage = fakeStorage({ [CONSENT_KEY]: '0' });
    expect(withdrawConsent(storage)).toBe(false);
    expect(storage.data.has(CONSENT_KEY)).toBe(false);
  });

  it('con el almacenamiento bloqueado no lanza', () => {
    const blocked = {
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
      removeItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    };
    expect(withdrawConsent(blocked)).toBe(false);
  });
});

describe('shouldPersistSession', () => {
  it('saves only with consent and the save box ticked', () => {
    expect(shouldPersistSession({ granted: true, saveText: true, demoRequested: false })).toBe(
      true,
    );
    expect(shouldPersistSession({ granted: true, saveText: false, demoRequested: false })).toBe(
      false,
    );
    expect(shouldPersistSession({ granted: false, saveText: true, demoRequested: false })).toBe(
      false,
    );
  });

  it('never saves when the practice started from the example chat', () => {
    expect(shouldPersistSession({ granted: true, saveText: true, demoRequested: true })).toBe(
      false,
    );
  });
});

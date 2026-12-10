'use client';

import { useState } from 'react';
import { withdrawConsent } from '@/lib/consent';
import { WITHDRAW_BUTTON, WITHDRAW_DONE, WITHDRAW_NONE } from '@/lib/privacy-copy';
import { btnOutline } from './ui';

/** Retira el consentimiento guardado en este navegador y lo dice en una region de estado. */
export function WithdrawConsent() {
  const [result, setResult] = useState<'withdrawn' | 'none' | null>(null);

  function withdraw() {
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
    } catch {
      // Almacenamiento bloqueado: no hay consentimiento guardado que retirar.
    }
    setResult(storage && withdrawConsent(storage) ? 'withdrawn' : 'none');
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      <button type="button" onClick={withdraw} className={`${btnOutline} w-fit`}>
        {WITHDRAW_BUTTON}
      </button>
      <p role="status" className="text-[0.9375rem] text-on-surface">
        {result === 'withdrawn' ? WITHDRAW_DONE : result === 'none' ? WITHDRAW_NONE : ''}
      </p>
    </div>
  );
}

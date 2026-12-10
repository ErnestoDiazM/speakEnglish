'use client';

import type { Level, Scenario } from '@speak/shared';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useConsent, useSaveTextChoice } from '@/hooks/use-consent';
import { shouldPersistSession } from '@/lib/consent';
import { useHydrated } from '@/hooks/use-hydrated';
import { homeHref } from '@/lib/scenarios';
import { PracticeScreen } from './practice-screen';

interface PracticeGateProps {
  scenario: Scenario;
  level: Level;
  /** La URL trae `modo=demo`: charla de ejemplo, no envia nada. */
  demoRequested: boolean;
}

/**
 * Puerta de /practica. Tras hidratar lee el consentimiento y la eleccion de guardar frases; sin
 * consentimiento y sin modo demo vuelve al inicio conservando situacion y nivel. No pinta nada
 * hasta hidratar, asi la redireccion nunca se decide con el snapshot del servidor.
 */
export function PracticeGate({ scenario, level, demoRequested }: PracticeGateProps) {
  const router = useRouter();
  const hydrated = useHydrated();
  const { granted } = useConsent();
  const { saveText } = useSaveTextChoice();
  const allowed = granted || demoRequested;

  useEffect(() => {
    if (hydrated && !allowed) router.replace(homeHref(scenario, level));
  }, [hydrated, allowed, router, scenario, level]);

  if (!hydrated || !allowed) return null;
  return (
    <PracticeScreen
      scenario={scenario}
      level={level}
      saveText={shouldPersistSession({ granted, saveText, demoRequested })}
      hasConsent={granted}
      startInDemo={demoRequested}
    />
  );
}

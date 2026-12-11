import type { HintKind, HintResponse, Level, Scenario } from '@speak/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { describeError, isAbortError, type UiError } from '@/lib/api/errors';
import { requestHint } from '@/lib/api/hint';
import { afterSeconds } from '@/lib/format';
import type { Exchange } from '@/lib/exchange';
import { buildHistory } from '@/lib/history';
import { DEMO_HINTS } from '@/lib/demo-script';

export type HintState =
  | { status: 'idle' }
  | { status: 'loading'; kind: HintKind }
  | { status: 'done'; kind: HintKind; hint: HintResponse }
  | { status: 'error'; kind: HintKind; query?: string; error: UiError };

interface Options {
  scenario: Scenario;
  level: Level;
  /** Turnos actuales (para armar el historial). */
  exchanges: readonly Exchange[];
  /** Paso del guion de demo: si no es null, las pistas son fijas y no se llama a la API. */
  demoStep: number | null;
}

/**
 * "Si te trabas": POST /api/hint. Un 429 TOO_MANY_REQUESTS no es un error visible: solo apaga
 * los chips con una cuenta atras (`cooldownUntil`).
 */
export function useHints({ scenario, level, exchanges, demoStep }: Options) {
  const [state, setState] = useState<HintState>({ status: 'idle' });
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  const latest = useRef({ scenario, level, exchanges, demoStep });
  useEffect(() => {
    latest.current = { scenario, level, exchanges, demoStep };
  });

  const ask = useCallback(async (kind: HintKind, query?: string) => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const current = latest.current;
    setState({ status: 'loading', kind });

    if (current.demoStep !== null) {
      const hint =
        kind === 'next-idea'
          ? DEMO_HINTS['next-idea'](current.scenario, current.demoStep)
          : DEMO_HINTS['how-to-say']();
      setState({ status: 'done', kind, hint });
      return;
    }

    try {
      const hint = await requestHint(
        {
          scenario: current.scenario,
          level: current.level,
          history: buildHistory(current.exchanges),
          kind,
          ...(kind === 'how-to-say' && query ? { query } : {}),
        },
        abort.signal,
      );
      if (!abort.signal.aborted) setState({ status: 'done', kind, hint });
    } catch (error) {
      if (isAbortError(error) || abort.signal.aborted) return;
      const ui = describeError(error, 'hint');
      if (ui.kind === 'rate-limit') {
        setCooldownUntil(afterSeconds(ui.retryAfterSeconds ?? 0));
        setState({ status: 'idle' });
      } else {
        setState({ status: 'error', kind, ...(query ? { query } : {}), error: ui });
      }
    }
  }, []);

  const dismiss = useCallback(() => setState({ status: 'idle' }), []);

  useEffect(() => () => controller.current?.abort(), []);

  return { state, cooldownUntil, ask, dismiss };
}

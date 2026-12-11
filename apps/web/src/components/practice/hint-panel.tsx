'use client';

import { MAX_HINT_QUERY_CHARS } from '@speak/shared';
import { useId, useState, type FormEvent } from 'react';
import type { HintState } from '@/hooks/use-hints';
import { formatWait } from '@/lib/format';
import { Banner } from '../banner';
import { LightbulbIcon } from '../icons';
import { btnOutline, chip } from '../ui';

interface HintPanelProps {
  state: HintState;
  /** Segundos de espera restantes tras un 429 TOO_MANY_REQUESTS (0 = sin espera). */
  cooldown: number;
  /** Motivo por el que los chips estan apagados (graba, transcribe, el tutor responde). */
  disabledReason: string | null;
  onAsk: (kind: 'next-idea' | 'how-to-say', query?: string) => void;
  onUse: (suggestion: string) => void;
  onDismiss: () => void;
}

/** "Si te trabas": chips, input "¿Como digo ...?" y banner con la sugerencia. */
export function HintPanel({
  state,
  cooldown,
  disabledReason,
  onAsk,
  onUse,
  onDismiss,
}: HintPanelProps) {
  const [asking, setAsking] = useState(false);
  const [query, setQuery] = useState('');
  const inputId = useId();
  const reasonId = useId();

  const loading = state.status === 'loading';
  const blocked = Boolean(disabledReason) || cooldown > 0 || loading;
  const reason =
    disabledReason ??
    (cooldown > 0 ? `Espera ${formatWait(cooldown)} para pedir otra pista` : null);

  function ask(kind: 'next-idea' | 'how-to-say', text?: string) {
    if (blocked) return;
    onAsk(kind, text);
  }

  function submitQuery(event: FormEvent) {
    event.preventDefault();
    const text = query.trim();
    if (!text) return;
    ask('how-to-say', text);
    setAsking(false);
  }

  const chipLabel = (kind: 'next-idea' | 'how-to-say', idle: string): string =>
    loading && state.kind === kind ? 'Pensando…' : idle;

  return (
    <section aria-label="Ayuda para seguir" className="flex flex-col gap-3">
      <div className="-mx-4 flex items-center gap-2 [scrollbar-width:none] overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <span className="type-label shrink-0 text-on-surface-variant">Si te trabas:</span>
        <button
          type="button"
          aria-disabled={blocked}
          aria-busy={loading && state.kind === 'next-idea'}
          aria-describedby={reason ? reasonId : undefined}
          onClick={() => ask('next-idea')}
          className={chip}
        >
          <LightbulbIcon className="size-5" />
          {chipLabel('next-idea', 'Dame una idea para seguir')}
        </button>
        <button
          type="button"
          aria-disabled={blocked}
          aria-busy={loading && state.kind === 'how-to-say'}
          aria-expanded={asking}
          aria-describedby={reason ? reasonId : undefined}
          onClick={() => !blocked && setAsking((open) => !open)}
          className={chip}
        >
          {chipLabel('how-to-say', '¿Cómo digo …?')}
        </button>
        {reason ? (
          <span
            id={reasonId}
            className="shrink-0 rounded-full bg-surface-container px-3 py-1 text-[0.8125rem] text-on-surface-variant"
          >
            {reason}
          </span>
        ) : null}
      </div>

      {asking ? (
        <form onSubmit={submitQuery} className="flex flex-wrap items-center gap-2">
          <label htmlFor={inputId} className="sr-only">
            Qué quieres decir, en español
          </label>
          <input
            id={inputId}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === 'Escape' && setAsking(false)}
            maxLength={MAX_HINT_QUERY_CHARS}
            placeholder="Escribe en español qué quieres decir"
            autoComplete="off"
            autoFocus
            className="min-h-11 min-w-0 flex-1 basis-64 rounded-banner border border-outline bg-surface-container-lowest px-4 text-base"
          />
          <button type="submit" aria-disabled={!query.trim() || blocked} className={btnOutline}>
            Pedir
          </button>
        </form>
      ) : null}

      {state.status === 'done' ? (
        <Banner tone="status" variant="hint" action={{ label: 'Cerrar', onClick: onDismiss }}>
          <span className="flex flex-col gap-1 text-on-surface">
            <button
              type="button"
              onClick={() => onUse(state.hint.suggestion)}
              lang="en"
              className="w-fit text-left text-title font-semibold underline decoration-2 underline-offset-4"
            >
              {state.hint.suggestion}
            </button>
            <span className="text-[0.9375rem]">
              {state.hint.note ? `${state.hint.note} ` : ''}Toca la frase para llevarla al mensaje.
            </span>
          </span>
        </Banner>
      ) : null}

      {state.status === 'error' ? (
        <Banner
          tone="alert"
          action={{ label: 'Reintentar', onClick: () => onAsk(state.kind, state.query) }}
        >
          {state.error.message}
        </Banner>
      ) : null}
    </section>
  );
}

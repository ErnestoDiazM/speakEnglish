'use client';

import type { RecurringError, SessionSummary as SessionSummaryData } from '@speak/shared';
import { useEffect, useRef } from 'react';
import { useSessionSummary } from '@/hooks/use-session-summary';
import type { SessionCredentials } from '@/lib/api/chat';
import {
  SUMMARY_DELETED,
  SUMMARY_SAVED_BODY,
  SUMMARY_SAVED_TITLE,
  SUMMARY_UNSAVED_BODY,
  SUMMARY_UNSAVED_TITLE,
} from '@/lib/privacy-copy';
import { summaryLine } from '@/lib/summary';
import { CheckIcon, VolumeIcon } from '../icons';
import { PrivacyLink } from '../privacy-link';
import { btnOutline, btnPill, btnPrimary, column, shell } from '../ui';

interface SessionSummaryProps {
  /** Resumen local: se pinta al instante y la API lo enriquece. */
  local: SessionSummaryData;
  /** Sesion guardada en la API; null si no se guardo nada (demo, o el alumno no activo guardar). */
  session: SessionCredentials | null;
  /** Charla de ejemplo: no se muestra la seccion de privacidad (no hay nada que guardar ni enviar). */
  demo: boolean;
  canListen: boolean;
  onListen: (text: string) => void;
  onSessionDeleted: () => void;
  onRestart: () => void;
  onChangeScenario: () => void;
}

const sectionLabel = 'type-label text-on-surface-variant';

interface ListenButtonProps {
  text: string;
  onListen: (text: string) => void;
}

function ListenButton({ text, onListen }: ListenButtonProps) {
  return (
    <button
      type="button"
      onClick={() => onListen(text)}
      aria-label={`Oír «${text}»`}
      className={btnPill}
    >
      <VolumeIcon className="size-5" />
      <span className="type-label text-on-surface">Oír</span>
    </button>
  );
}

interface RecurringErrorCardProps {
  error: RecurringError;
  canListen: boolean;
  onListen: (text: string) => void;
}

/** Un error que se repite: nombre, explicacion en espanol y ejemplos de lo dicho -> lo correcto. */
function RecurringErrorCard({ error, canListen, onListen }: RecurringErrorCardProps) {
  return (
    <article className="animate-surface-enter flex flex-col gap-3 rounded-card border border-outline-variant bg-surface-container-lowest p-4">
      <h3 lang="en" className="font-display text-headline-md">
        {error.pattern}
      </h3>
      <p className="text-[0.9375rem] text-on-surface-variant">{error.explanation}</p>
      {error.examples.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {error.examples.map((example) => (
            <li
              key={`${example.from}→${example.to}`}
              className="flex flex-wrap items-center gap-x-2 gap-y-2"
            >
              <span className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-x-2 gap-y-1">
                {example.from ? (
                  <span
                    lang="en"
                    className="rounded-fragment bg-error-container px-1.5 text-on-error-container line-through decoration-2"
                  >
                    {example.from}
                  </span>
                ) : null}
                <span aria-hidden="true" className="text-on-surface-variant">
                  →
                </span>
                <span
                  lang="en"
                  className="rounded-fragment bg-secondary-container px-1.5 font-semibold text-on-secondary-container underline decoration-2 underline-offset-4"
                >
                  {example.to}
                </span>
              </span>
              {canListen && example.to ? (
                <ListenButton text={example.to} onListen={onListen} />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

/**
 * Resumen de la sesion. Muestra al instante el resumen local y, si la API responde con el resumen
 * con IA, lo reemplaza por sus bloques (logros, errores que se repiten, frases, nivel sugerido).
 * Todo es texto plano de React: nada de HTML del modelo.
 */
export function SessionSummary({
  local,
  session,
  demo,
  canListen,
  onListen,
  onSessionDeleted,
  onRestart,
  onChangeScenario,
}: SessionSummaryProps) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);

  const { summary, loading, deletion, canDelete, remove } = useSessionSummary({
    local,
    session,
    onDeleted: onSessionDeleted,
  });
  const enriched = summary.source === 'llm';
  const deleteBlocked = loading || deletion.status === 'deleting';

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className={`${shell} py-8`}>
        <div className={`${column} flex flex-col gap-8`}>
          <header className="flex flex-col gap-3">
            <h1 ref={title} tabIndex={-1} className="font-display text-headline-lg outline-none">
              Esto practicaste hoy
            </h1>
            <p className="text-headline-md font-display text-on-surface-variant">
              {summaryLine(summary)}
            </p>
            {summary.suggestedLevel ? (
              <p className="type-label text-on-surface">
                Nivel sugerido para tu próxima charla:{' '}
                <span className="font-mono">{summary.suggestedLevel}</span>
              </p>
            ) : null}
            <p role="status" className={loading ? 'type-label text-on-surface-variant' : 'sr-only'}>
              {loading ? 'Preparando tu resumen…' : enriched ? 'Tu resumen está listo.' : ''}
            </p>
          </header>

          {enriched && summary.achievements.length > 0 ? (
            <section aria-labelledby="logros" className="flex flex-col gap-3">
              <h2 id="logros" className={sectionLabel}>
                Lo que te salió bien
              </h2>
              <ul className="flex flex-col gap-2">
                {summary.achievements.map((achievement) => (
                  <li key={achievement} className="flex items-start gap-3">
                    <CheckIcon className="mt-0.5 size-6 shrink-0 text-secondary" />
                    <span>{achievement}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {summary.recurringErrors.length > 0 ? (
            <section aria-labelledby="errores" className="flex flex-col gap-3">
              <h2 id="errores" className={sectionLabel}>
                Errores que se repiten
              </h2>
              <div className="flex flex-col gap-3">
                {summary.recurringErrors.map((error) => (
                  <RecurringErrorCard
                    key={`${error.pattern}|${error.explanation}`}
                    error={error}
                    canListen={canListen}
                    onListen={onListen}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {summary.practicePhrases.length > 0 ? (
            <section aria-labelledby="frases" className="flex flex-col gap-3">
              <h2 id="frases" className={sectionLabel}>
                Frases para practicar en voz alta
              </h2>
              <ul className="flex flex-col gap-2">
                {summary.practicePhrases.map((phrase) => (
                  <li
                    key={phrase}
                    className="flex flex-wrap items-center gap-3 border-l-2 border-primary pl-4"
                  >
                    <span
                      lang="en"
                      className="min-w-0 flex-1 basis-60 font-display text-headline-md"
                    >
                      {phrase}
                    </span>
                    {canListen ? <ListenButton text={phrase} onListen={onListen} /> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="text-on-surface-variant">Sin ajustes pendientes. Buen trabajo.</p>
          )}

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onRestart} className={btnPrimary}>
              Practicar otra vez
            </button>
            <button type="button" onClick={onChangeScenario} className={btnOutline}>
              Cambiar situación
            </button>
          </div>

          {!demo ? (
            <section
              aria-labelledby="privacidad"
              className="flex flex-col gap-3 border-t border-outline-variant pt-6"
            >
              <h2 id="privacidad" className={sectionLabel}>
                {session ? SUMMARY_SAVED_TITLE : SUMMARY_UNSAVED_TITLE}
              </h2>
              {!session || canDelete ? (
                <p className="max-w-[56ch] text-[0.9375rem] text-on-surface-variant">
                  {session ? SUMMARY_SAVED_BODY : SUMMARY_UNSAVED_BODY}
                </p>
              ) : null}
              {session && canDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!deleteBlocked) void remove();
                  }}
                  aria-disabled={deleteBlocked}
                  className={`${btnOutline} w-fit`}
                >
                  {deletion.status === 'deleting' ? 'Borrando…' : 'Borrar mi sesión'}
                </button>
              ) : null}
              {session ? (
                <p
                  role="status"
                  className={
                    deletion.status === 'deleted' || deletion.status === 'failed'
                      ? 'text-[0.9375rem] text-on-surface'
                      : 'sr-only'
                  }
                >
                  {deletion.status === 'deleted'
                    ? SUMMARY_DELETED
                    : deletion.status === 'failed'
                      ? deletion.message
                      : ''}
                </p>
              ) : null}
              <p className="text-[0.9375rem]">
                <PrivacyLink />
              </p>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

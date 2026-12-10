'use client';

import { useEffect, useRef } from 'react';
import { summaryLine, type SessionSummaryData } from '@/lib/summary';
import { VolumeIcon } from '../icons';
import { btnOutline, btnPill, btnPrimary, column, shell } from '../ui';
import { CorrectionCard } from './correction-cards';

interface SessionSummaryProps {
  data: SessionSummaryData;
  canListen: boolean;
  onListen: (text: string) => void;
  onRestart: () => void;
  onChangeScenario: () => void;
}

/**
 * Resumen local de la sesion. Recibe `SessionSummaryData` por props: en la Fase 4 se alimentara
 * desde la API sin tocar esta presentacion.
 */
export function SessionSummary({
  data,
  canListen,
  onListen,
  onRestart,
  onChangeScenario,
}: SessionSummaryProps) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className={`${shell} py-8`}>
        <div className={`${column} flex flex-col gap-8`}>
          <header className="flex flex-col gap-3">
            <h1 ref={title} tabIndex={-1} className="font-display text-headline-lg outline-none">
              Esto practicaste hoy
            </h1>
            <p className="text-headline-md font-display text-on-surface-variant">
              {summaryLine(data)}
            </p>
          </header>

          {data.review.length > 0 ? (
            <section aria-labelledby="repasar" className="flex flex-col gap-3">
              <h2 id="repasar" className="type-label text-on-surface-variant">
                Para repasar
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {data.review.map((item, index) => (
                  <CorrectionCard
                    key={item.exchangeId}
                    id={`repaso-${item.exchangeId}`}
                    index={index}
                    change={item.change}
                    onListen={onListen}
                    canListen={canListen}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {data.phrases.length > 0 ? (
            <section aria-labelledby="frases" className="flex flex-col gap-3">
              <h2 id="frases" className="type-label text-on-surface-variant">
                Frases para repetir en voz alta
              </h2>
              <ul className="flex flex-col gap-2">
                {data.phrases.map((phrase) => (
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
                    {canListen ? (
                      <button
                        type="button"
                        onClick={() => onListen(phrase)}
                        aria-label={`Oír «${phrase}»`}
                        className={btnPill}
                      >
                        <VolumeIcon className="size-5" />
                        <span className="type-label text-on-surface">Oír</span>
                      </button>
                    ) : null}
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
        </div>
      </div>
    </div>
  );
}

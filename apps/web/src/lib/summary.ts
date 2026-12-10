import type { CorrectionChange } from '@speak/shared';
import type { Exchange } from './exchange';

const MAX_REVIEW_ITEMS = 5;

interface ReviewItem {
  exchangeId: string;
  change: CorrectionChange;
}

/** Datos de la pantalla de resumen. La Fase 4 los alimentara desde la API sin tocar la UI. */
export interface SessionSummaryData {
  turns: number;
  adjustedTurns: number;
  /** El primer cambio de cada turno con ajustes, del mas reciente al mas antiguo (max. 5). */
  review: ReviewItem[];
  /** `corrected` de esos mismos turnos, para repetir en voz alta. */
  phrases: string[];
}

export function buildSummary(exchanges: readonly Exchange[]): SessionSummaryData {
  const done = exchanges.filter((e) => e.status === 'complete');
  const adjusted = done.filter(
    (e) => e.corrections && !e.corrections.isCorrect && e.corrections.changes.length > 0,
  );
  const picked = [...adjusted].reverse().slice(0, MAX_REVIEW_ITEMS);
  const review = picked.flatMap<ReviewItem>((e) => {
    const change = e.corrections?.changes[0];
    return change ? [{ exchangeId: e.id, change }] : [];
  });
  const phrases = [
    ...new Set(picked.map((e) => e.corrections?.corrected.trim() ?? '').filter(Boolean)),
  ];
  return { turns: done.length, adjustedTurns: adjusted.length, review, phrases };
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "Hoy practicaste 6 turnos. 4 tuvieron ajustes." */
export function summaryLine({ turns, adjustedTurns }: SessionSummaryData): string {
  const practiced = `Hoy practicaste ${plural(turns, 'turno', 'turnos')}.`;
  if (adjustedTurns === 0) return `${practiced} Ninguno tuvo ajustes.`;
  return `${practiced} ${adjustedTurns === 1 ? '1 tuvo ajustes.' : `${adjustedTurns} tuvieron ajustes.`}`;
}

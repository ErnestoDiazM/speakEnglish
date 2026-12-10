import { summarizeCorrections, type SessionSummary } from '@speak/shared';
import type { Exchange } from './exchange';

/**
 * Resumen instantaneo, calculado en el navegador con la misma funcion pura que usa la API como
 * respaldo (`summarizeCorrections`). Solo cuentan los turnos completos; `null` = sin correcciones.
 */
export function localSummary(exchanges: readonly Exchange[]): SessionSummary {
  return summarizeCorrections(
    exchanges.filter((e) => e.status === 'complete').map((e) => e.corrections ?? null),
  );
}

/**
 * Mezcla la respuesta de la API con el resumen local. Si la API no llego, o solo trajo su propio
 * respaldo (`source: 'local'`), se queda el local. Los conteos son siempre los locales: son lo que
 * el alumno vio, aunque el servidor haya guardado menos turnos (p. ej. una sesion que caduco).
 */
export function mergeSummary(local: SessionSummary, remote: SessionSummary | null): SessionSummary {
  if (!remote || remote.source !== 'llm') return local;
  return { ...remote, turns: local.turns, adjustedTurns: local.adjustedTurns };
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "Hoy practicaste 6 turnos. 4 tuvieron ajustes." */
export function summaryLine({
  turns,
  adjustedTurns,
}: Pick<SessionSummary, 'turns' | 'adjustedTurns'>): string {
  const practiced = `Hoy practicaste ${plural(turns, 'turno', 'turnos')}.`;
  if (adjustedTurns === 0) return `${practiced} Ninguno tuvo ajustes.`;
  return `${practiced} ${adjustedTurns === 1 ? '1 tuvo ajustes.' : `${adjustedTurns} tuvieron ajustes.`}`;
}

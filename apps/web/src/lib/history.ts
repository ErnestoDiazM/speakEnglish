import { MAX_HISTORY_TURN_CHARS, MAX_REQUEST_HISTORY_TURNS, type ChatTurn } from '@speak/shared';
import type { Exchange } from './exchange';

/**
 * Historial para la API: pares user/tutor de turnos COMPLETOS, alternados y empezando en `user`,
 * como maximo 12 mensajes (los mas recientes). Los turnos fallidos o cortados no entran.
 */
export function buildHistory(exchanges: readonly Exchange[]): ChatTurn[] {
  const turns = exchanges
    .filter((e) => e.status === 'complete' && e.userText.trim() && e.tutorText.trim())
    .flatMap<ChatTurn>((e) => [
      { role: 'user', text: e.userText.trim().slice(0, MAX_HISTORY_TURN_CHARS) },
      { role: 'tutor', text: e.tutorText.trim().slice(0, MAX_HISTORY_TURN_CHARS) },
    ]);
  return turns.slice(-MAX_REQUEST_HISTORY_TURNS);
}

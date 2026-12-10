import type { ChatTurn } from '@speak/shared';

/**
 * Roles must alternate user, tutor, user, tutor... and end in tutor (the next message is a user
 * turn). A leading tutor greeting and a trailing user turn are trimmed, since a normal UI produces
 * them; anything still out of order is a broken or tampered client history and is dropped.
 */
export function normalizeHistory(history: readonly ChatTurn[]): readonly ChatTurn[] {
  const start = history.findIndex((turn) => turn.role === 'user');
  if (start === -1) {
    return [];
  }
  let trimmed = history.slice(start);
  if (trimmed.at(-1)?.role === 'user') {
    trimmed = trimmed.slice(0, -1);
  }
  const alternates = trimmed.every((turn, i) => turn.role === (i % 2 === 0 ? 'user' : 'tutor'));
  return alternates && trimmed.length % 2 === 0 ? trimmed : [];
}

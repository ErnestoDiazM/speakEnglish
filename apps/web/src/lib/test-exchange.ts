import type { Exchange } from './exchange';

let counter = 0;

/** Exchange de prueba con valores por defecto de un turno completo. */
export function makeExchange(overrides: Partial<Exchange> = {}): Exchange {
  counter += 1;
  return {
    id: `e${counter}`,
    userText: `user ${counter}`,
    source: 'typed',
    audio: null,
    tutorText: `tutor ${counter}`,
    corrections: null,
    status: 'complete',
    error: null,
    startedAt: 0,
    ...overrides,
  };
}

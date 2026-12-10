import { describe, expect, it } from 'vitest';
import { MAX_REQUEST_HISTORY_TURNS } from '@speak/shared';
import { buildHistory } from './history';
import { makeExchange } from './test-exchange';

describe('buildHistory', () => {
  it('alterna user/tutor y empieza en user', () => {
    const history = buildHistory([makeExchange({ userText: 'a', tutorText: 'b' })]);
    expect(history).toEqual([
      { role: 'user', text: 'a' },
      { role: 'tutor', text: 'b' },
    ]);
  });

  it('conserva como maximo los 12 mensajes mas recientes sin romper los pares', () => {
    const exchanges = Array.from({ length: 9 }, (_, i) =>
      makeExchange({ userText: `u${i}`, tutorText: `t${i}` }),
    );
    const history = buildHistory(exchanges);
    expect(history).toHaveLength(MAX_REQUEST_HISTORY_TURNS);
    expect(history[0]).toEqual({ role: 'user', text: 'u3' });
    expect(history.at(-1)).toEqual({ role: 'tutor', text: 't8' });
    history.forEach((turn, i) => expect(turn.role).toBe(i % 2 === 0 ? 'user' : 'tutor'));
  });

  it('excluye turnos fallidos, cortados, en curso o sin texto del tutor', () => {
    const history = buildHistory([
      makeExchange({ status: 'failed', tutorText: '' }),
      makeExchange({ status: 'cut', tutorText: 'parcial' }),
      makeExchange({ status: 'streaming' }),
      makeExchange({ status: 'complete', tutorText: '   ' }),
      makeExchange({ userText: 'ok', tutorText: 'sí' }),
    ]);
    expect(history).toEqual([
      { role: 'user', text: 'ok' },
      { role: 'tutor', text: 'sí' },
    ]);
  });

  it('recorta cada turno al maximo que acepta la API (600)', () => {
    const [user, tutor] = buildHistory([
      makeExchange({ userText: 'x'.repeat(700), tutorText: 'y'.repeat(700) }),
    ]);
    expect(user?.text).toHaveLength(600);
    expect(tutor?.text).toHaveLength(600);
  });

  it('sin turnos devuelve un historial vacio', () => {
    expect(buildHistory([])).toEqual([]);
  });
});

import type { Corrections } from '@speak/shared';
import { describe, expect, it } from 'vitest';
import { buildSummary, summaryLine } from './summary';
import { makeExchange } from './test-exchange';

const withChange = (n: number): Corrections => ({
  original: `o${n}`,
  corrected: `c${n}`,
  changes: [
    { from: `f${n}`, to: `t${n}`, explanation: 'x' },
    { from: 'segundo', to: 'cambio', explanation: 'y' },
  ],
  isCorrect: false,
});

describe('buildSummary', () => {
  it('cuenta turnos completos y con ajustes; repasa el primer cambio, del mas reciente al mas antiguo', () => {
    const data = buildSummary([
      makeExchange({ corrections: withChange(1) }),
      makeExchange({
        corrections: { original: 'a', corrected: 'a', changes: [], isCorrect: true },
      }),
      makeExchange({ corrections: withChange(3) }),
      makeExchange({ status: 'failed', corrections: withChange(4) }),
      makeExchange({ corrections: null }),
    ]);
    expect(data.turns).toBe(4);
    expect(data.adjustedTurns).toBe(2);
    expect(data.review.map((r) => r.change.from)).toEqual(['f3', 'f1']);
    expect(data.phrases).toEqual(['c3', 'c1']);
  });

  it('limita el repaso a 5 elementos', () => {
    const data = buildSummary(
      Array.from({ length: 8 }, (_, i) => makeExchange({ corrections: withChange(i) })),
    );
    expect(data.review).toHaveLength(5);
    expect(data.review[0]?.change.from).toBe('f7');
  });
});

describe('summaryLine', () => {
  it('redacta singular, plural y cero ajustes', () => {
    const base = { review: [], phrases: [] };
    expect(summaryLine({ ...base, turns: 6, adjustedTurns: 4 })).toBe(
      'Hoy practicaste 6 turnos. 4 tuvieron ajustes.',
    );
    expect(summaryLine({ ...base, turns: 1, adjustedTurns: 1 })).toBe(
      'Hoy practicaste 1 turno. 1 tuvo ajustes.',
    );
    expect(summaryLine({ ...base, turns: 3, adjustedTurns: 0 })).toBe(
      'Hoy practicaste 3 turnos. Ninguno tuvo ajustes.',
    );
  });
});

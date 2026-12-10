import type { Corrections, SessionSummary } from '@speak/shared';
import { describe, expect, it } from 'vitest';
import { localSummary, mergeSummary, summaryLine } from './summary';
import { makeExchange } from './test-exchange';

const withChange = (n: number): Corrections => ({
  original: `o${n}`,
  corrected: `c${n}`,
  changes: [{ from: `f${n}`, to: `t${n}`, explanation: `e${n}` }],
  isCorrect: false,
});

const llm: SessionSummary = {
  source: 'llm',
  turns: 2,
  adjustedTurns: 1,
  achievements: ['Mantuviste la conversación.'],
  recurringErrors: [
    { pattern: 'Pasado', explanation: 'Usa el pasado.', examples: [{ from: 'go', to: 'went' }] },
  ],
  practicePhrases: ['I went home.', 'She went out.', 'We went in.'],
  suggestedLevel: 'B1',
};

describe('localSummary', () => {
  it('cuenta solo turnos completos y usa las correcciones compartidas', () => {
    const data = localSummary([
      makeExchange({ corrections: withChange(1) }),
      makeExchange({
        corrections: { original: 'a', corrected: 'a', changes: [], isCorrect: true },
      }),
      makeExchange({ status: 'failed', corrections: withChange(4) }),
      makeExchange({ corrections: null }),
    ]);
    expect(data).toMatchObject({
      source: 'local',
      turns: 3,
      adjustedTurns: 1,
      suggestedLevel: null,
    });
    expect(data.practicePhrases).toEqual(['c1']);
    expect(data.recurringErrors[0]?.examples).toEqual([{ from: 'f1', to: 't1' }]);
  });
});

describe('mergeSummary', () => {
  const local = localSummary([makeExchange({ corrections: withChange(1) }), makeExchange()]);

  it('sin respuesta de la API se queda con el local', () => {
    expect(mergeSummary(local, null)).toBe(local);
  });

  it('una respuesta con source local de la API no reemplaza al local', () => {
    expect(mergeSummary(local, { ...llm, source: 'local' })).toBe(local);
  });

  it('una respuesta del LLM aporta el contenido pero conserva los conteos locales', () => {
    const merged = mergeSummary({ ...local, turns: 6, adjustedTurns: 4 }, llm);
    expect(merged).toMatchObject({
      source: 'llm',
      turns: 6,
      adjustedTurns: 4,
      suggestedLevel: 'B1',
    });
    expect(merged.practicePhrases).toEqual(llm.practicePhrases);
  });
});

describe('summaryLine', () => {
  it('redacta singular, plural y cero ajustes', () => {
    expect(summaryLine({ turns: 6, adjustedTurns: 4 })).toBe(
      'Hoy practicaste 6 turnos. 4 tuvieron ajustes.',
    );
    expect(summaryLine({ turns: 1, adjustedTurns: 1 })).toBe(
      'Hoy practicaste 1 turno. 1 tuvo ajustes.',
    );
    expect(summaryLine({ turns: 3, adjustedTurns: 0 })).toBe(
      'Hoy practicaste 3 turnos. Ninguno tuvo ajustes.',
    );
  });
});

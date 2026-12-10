import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_SUMMARY_RECURRING_ERRORS,
  SessionSummaryModelOutputSchema,
  SessionSummarySchema,
  summarizeCorrections,
} from '../dist/index.js';

const change = (from, to, explanation) => ({ from, to, explanation });
const turn = (corrected, changes) => ({
  original: 'x',
  corrected,
  changes,
  isCorrect: changes.length === 0,
});

const validOutput = {
  achievements: ['Hablaste con fluidez.'],
  recurringErrors: [
    {
      pattern: 'Past tense',
      explanation: 'Usa el pasado irregular.',
      examples: [{ from: 'goed', to: 'went' }],
    },
  ],
  practicePhrases: ['I went home.', 'She ate dinner.', 'We saw a film.'],
  suggestedLevel: 'B1',
};

test('summarizeCorrections of an empty session has no content', () => {
  const summary = summarizeCorrections([]);
  assert.deepEqual(summary, {
    source: 'local',
    turns: 0,
    adjustedTurns: 0,
    achievements: [],
    recurringErrors: [],
    practicePhrases: [],
    suggestedLevel: null,
  });
});

test('summarizeCorrections counts turns and ignores null or correct ones', () => {
  const summary = summarizeCorrections([
    null,
    turn('Fine.', []),
    turn('I went home.', [change('goed', 'went', 'Pasado irregular.')]),
  ]);
  assert.equal(summary.turns, 3);
  assert.equal(summary.adjustedTurns, 1);
  assert.deepEqual(summary.practicePhrases, ['I went home.']);
  assert.match(summary.achievements[0], /3 turnos/);
  assert.match(summary.achievements[1], /2 turnos salieron sin ningún ajuste/);
});

test('summarizeCorrections praises a session without corrections', () => {
  const summary = summarizeCorrections([turn('Fine.', [])]);
  assert.equal(summary.adjustedTurns, 0);
  assert.equal(summary.achievements.length, 2);
  assert.match(summary.achievements[0], /1 turno /);
});

test('summarizeCorrections groups repeated explanations, most frequent first, with distinct examples', () => {
  const summary = summarizeCorrections([
    turn('a', [change('goed', 'went', 'Pasado irregular.')]),
    turn('b', [
      change('eated', 'ate', 'pasado  IRREGULAR.'),
      change('a book', 'the book', 'Artículo.'),
    ]),
    turn('c', [change('goed', 'went', 'Pasado irregular.')]),
  ]);
  assert.equal(summary.recurringErrors.length, 2);
  const [first, second] = summary.recurringErrors;
  assert.equal(first.explanation, 'Pasado irregular.');
  assert.deepEqual(first.examples, [
    { from: 'goed', to: 'went' },
    { from: 'eated', to: 'ate' },
  ]);
  assert.equal(first.pattern, 'goed → went');
  assert.equal(second.explanation, 'Artículo.');
});

test('summarizeCorrections caps recurring errors and practice phrases', () => {
  const turns = Array.from({ length: 8 }, (_, i) =>
    turn(`Sentence ${i}.`, [change(`w${i}`, `r${i}`, `Rule ${i}.`)]),
  );
  const summary = summarizeCorrections(turns);
  assert.equal(summary.recurringErrors.length, MAX_SUMMARY_RECURRING_ERRORS);
  assert.equal(summary.practicePhrases.length, 5);
  assert.equal(SessionSummarySchema.safeParse(summary).success, true);
});

test('summarizeCorrections is deterministic and does not mutate its input', () => {
  const turns = [turn('I went.', [change('goed', 'went', 'Pasado.')])];
  const snapshot = JSON.stringify(turns);
  assert.deepEqual(summarizeCorrections(turns), summarizeCorrections(turns));
  assert.equal(JSON.stringify(turns), snapshot);
});

test('the model output schema accepts a valid answer', () => {
  assert.deepEqual(SessionSummaryModelOutputSchema.parse(validOutput), validOutput);
});

test('the model output schema treats a missing suggestedLevel as null', () => {
  const rest = { ...validOutput };
  delete rest.suggestedLevel;
  assert.equal(SessionSummaryModelOutputSchema.parse(rest).suggestedLevel, null);
  assert.equal(
    SessionSummaryModelOutputSchema.parse({ ...rest, suggestedLevel: null }).suggestedLevel,
    null,
  );
});

test('the model output schema rejects out-of-bounds answers', () => {
  const bad = [
    { ...validOutput, achievements: [] },
    { ...validOutput, achievements: ['a', 'b', 'c', 'd'] },
    { ...validOutput, practicePhrases: ['one', 'two'] },
    { ...validOutput, practicePhrases: ['1', '2', '3', '4', '5', '6'] },
    { ...validOutput, suggestedLevel: 'B2' },
    { ...validOutput, recurringErrors: Array(4).fill(validOutput.recurringErrors[0]) },
    {
      ...validOutput,
      recurringErrors: [{ ...validOutput.recurringErrors[0], pattern: 'p'.repeat(81) }],
    },
    { ...validOutput, achievements: ['a'.repeat(201)] },
  ];
  for (const candidate of bad) {
    assert.equal(SessionSummaryModelOutputSchema.safeParse(candidate).success, false);
  }
});

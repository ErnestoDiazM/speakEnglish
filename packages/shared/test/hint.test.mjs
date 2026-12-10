import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  HintModelOutputSchema,
  MAX_HINT_NOTE_CHARS,
  MAX_HINT_SUGGESTION_CHARS,
} from '../dist/index.js';

test('accepts a suggestion with and without note', () => {
  const withNote = HintModelOutputSchema.parse({
    suggestion: 'I would like a coffee.',
    note: 'Mas cortes.',
  });
  assert.deepEqual(withNote, { suggestion: 'I would like a coffee.', note: 'Mas cortes.' });
  assert.equal(HintModelOutputSchema.parse({ suggestion: 'Hi!' }).note, undefined);
});

test('treats null or blank notes as absent', () => {
  assert.equal(HintModelOutputSchema.parse({ suggestion: 'Hi!', note: null }).note, undefined);
  assert.equal(HintModelOutputSchema.parse({ suggestion: 'Hi!', note: '  ' }).note, undefined);
});

test('rejects empty or oversized fields', () => {
  assert.equal(HintModelOutputSchema.safeParse({ suggestion: '  ' }).success, false);
  assert.equal(HintModelOutputSchema.safeParse({}).success, false);
  const long = 'a'.repeat(MAX_HINT_SUGGESTION_CHARS + 1);
  assert.equal(HintModelOutputSchema.safeParse({ suggestion: long }).success, false);
  const longNote = 'a'.repeat(MAX_HINT_NOTE_CHARS + 1);
  assert.equal(
    HintModelOutputSchema.safeParse({ suggestion: 'Hi', note: longNote }).success,
    false,
  );
});

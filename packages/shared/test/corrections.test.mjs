import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CorrectionsSchema, MAX_CORRECTION_CHANGES } from '../dist/index.js';

const change = { from: 'goed', to: 'went', explanation: 'Pasado irregular.' };
const valid = {
  original: 'I goed home',
  corrected: 'I went home',
  changes: [change],
  isCorrect: false,
};

test('accepts valid corrections', () => {
  assert.equal(CorrectionsSchema.safeParse(valid).success, true);
  assert.equal(
    CorrectionsSchema.safeParse({ ...valid, changes: [], isCorrect: true }).success,
    true,
  );
});

test('accepts exactly the maximum number of changes', () => {
  const changes = Array.from({ length: MAX_CORRECTION_CHANGES }, () => change);
  assert.equal(CorrectionsSchema.safeParse({ ...valid, changes }).success, true);
});

test('rejects more than 5 changes', () => {
  const changes = Array.from({ length: MAX_CORRECTION_CHANGES + 1 }, () => change);
  assert.equal(MAX_CORRECTION_CHANGES, 5);
  assert.equal(CorrectionsSchema.safeParse({ ...valid, changes }).success, false);
});

for (const field of ['original', 'corrected', 'changes', 'isCorrect']) {
  test(`rejects corrections missing "${field}"`, () => {
    const incomplete = structuredClone(valid);
    delete incomplete[field];
    assert.equal(CorrectionsSchema.safeParse(incomplete).success, false);
  });
}

test('rejects a change without explanation', () => {
  const broken = { ...valid, changes: [{ from: 'a', to: 'b' }] };
  assert.equal(CorrectionsSchema.safeParse(broken).success, false);
});

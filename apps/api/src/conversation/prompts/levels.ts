import type { Level } from '@speak/shared';

/** Vocabulary and length guidance per CEFR level. */
export const LEVEL_GUIDES: Record<Level, string> = {
  A2: 'Use very simple, common words and short present/past sentences. Maximum 2 short sentences (under 12 words each). Avoid idioms and phrasal verbs. Ask one easy question.',
  B1: 'Use everyday vocabulary and clear sentences. 2 sentences, occasionally 3. A few common phrasal verbs are fine; explain nothing, just keep it natural. Ask one open question.',
  C1: 'Use natural, rich vocabulary, idioms and varied structures like a fluent professional. Up to 3 sentences. Ask one thought-provoking question.',
};

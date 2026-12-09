import type { ChainEntry } from './free-models';
import { ExhaustionRegistry, SHORT_WAIT_SECONDS } from './exhaustion-registry';

const GROQ: ChainEntry = { provider: 'groq', model: 'openai/gpt-oss-20b' };
const GROQ_120B: ChainEntry = { provider: 'groq', model: 'openai/gpt-oss-120b' };
const OPENROUTER: ChainEntry = { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' };
const NOON = Date.parse('2026-03-10T12:00:00Z');

describe('ExhaustionRegistry', () => {
  it('uses Retry-After for short waits and expires', () => {
    const registry = new ExhaustionRegistry();

    registry.markExhausted(GROQ, 10, NOON);

    expect(registry.remainingSeconds(GROQ, NOON + 4000)).toBe(6);
    expect(registry.remainingSeconds(GROQ, NOON + 10_000)).toBe(0);
  });

  it('assumes a short wait when Retry-After is missing', () => {
    const registry = new ExhaustionRegistry();

    registry.markExhausted(GROQ, undefined, NOON);

    expect(registry.remainingSeconds(GROQ, NOON)).toBe(SHORT_WAIT_SECONDS);
  });

  it.each([0, -5, Number.NaN])('blocks at least 1 s when Retry-After is %s', (retryAfter) => {
    const registry = new ExhaustionRegistry();

    registry.markExhausted(GROQ, retryAfter, NOON);

    expect(registry.remainingSeconds(GROQ, NOON)).toBe(1);
    expect(registry.remainingSeconds(GROQ, NOON + 1000)).toBe(0);
  });

  it('waits for the provider day reset when Retry-After is longer than 60 s', () => {
    const registry = new ExhaustionRegistry();

    registry.markExhausted(GROQ, 61, NOON);

    expect(registry.remainingSeconds(GROQ, NOON)).toBe(12 * 3600);
  });

  it('tracks Groq models separately but OpenRouter as one account', () => {
    const registry = new ExhaustionRegistry();

    registry.markExhausted(GROQ, 30, NOON);
    registry.markExhausted(OPENROUTER, 30, NOON);

    expect(registry.remainingSeconds(GROQ_120B, NOON)).toBe(0);
    expect(
      registry.remainingSeconds({ provider: 'openrouter', model: 'another/model:free' }, NOON),
    ).toBe(30);
  });
});

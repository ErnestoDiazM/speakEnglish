import { resolveQuotaLimits } from '../quota/quota-limits';
import { DEFAULT_CHAIN, type ChainEntry } from './free-models';
import { resolveChain, validateChain } from './llm-chain';

const limits = resolveQuotaLimits(undefined);

describe('validateChain', () => {
  it('accepts the default chain with the default budgets', () => {
    expect(() => validateChain(DEFAULT_CHAIN, limits)).not.toThrow();
  });

  it('refuses a model outside the allow-list', () => {
    const chain: ChainEntry[] = [{ provider: 'groq', model: 'llama-3.3-70b-versatile' }];

    expect(() => validateChain(chain, limits)).toThrow('not in the free-model allow-list');
  });

  it('refuses an OpenRouter model without the :free suffix', () => {
    const chain: ChainEntry[] = [{ provider: 'openrouter', model: 'google/gemma-4-31b-it' }];

    expect(() => validateChain(chain, limits)).toThrow('without the :free suffix');
  });

  it('refuses a model with no quota budget', () => {
    const withoutBudget = new Map(limits);
    withoutBudget.delete('gemini:gemini-3.5-flash-lite:TOKENS');

    expect(() => validateChain(DEFAULT_CHAIN, withoutBudget)).toThrow(
      'gemini:gemini-3.5-flash-lite:TOKENS',
    );
  });

  it('accepts a budget explicitly set to zero (model disabled on purpose)', () => {
    const disabled = resolveQuotaLimits('{"gemini:gemini-3.5-flash-lite:REQUESTS":0}');

    expect(() => validateChain(DEFAULT_CHAIN, disabled)).not.toThrow();
  });
});

describe('resolveChain', () => {
  const base = { limits, requireProvider: false };

  it('keeps only enabled providers, in LLM_PROVIDERS order', () => {
    const chain = resolveChain({
      ...base,
      providerOrder: ['openrouter', 'groq', 'gemini'],
      enabled: new Set(['groq', 'openrouter']),
    });

    expect(chain.map((e) => e.provider)).toEqual(['openrouter', 'groq', 'groq']);
  });

  it('drops providers that LLM_PROVIDERS does not list', () => {
    const chain = resolveChain({
      ...base,
      providerOrder: ['gemini'],
      enabled: new Set(['groq', 'gemini']),
    });

    expect(chain.map((e) => e.provider)).toEqual(['gemini']);
  });

  it('returns an empty chain outside production when no provider has a key', () => {
    expect(resolveChain({ ...base, providerOrder: ['groq'], enabled: new Set() })).toEqual([]);
  });

  it('refuses to start in production without any enabled provider', () => {
    expect(() =>
      resolveChain({ ...base, requireProvider: true, providerOrder: ['groq'], enabled: new Set() }),
    ).toThrow('No LLM provider is enabled');
  });

  it('validates the whole chain even for providers without a key', () => {
    const chain: ChainEntry[] = [{ provider: 'openrouter', model: 'x/y' }];

    expect(() =>
      resolveChain({ ...base, chain, providerOrder: ['groq'], enabled: new Set(['groq']) }),
    ).toThrow('Invalid LLM chain');
  });
});

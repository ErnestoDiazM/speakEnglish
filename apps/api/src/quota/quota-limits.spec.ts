import {
  MAX_QUOTA_VALUE,
  overriddenQuotaKeys,
  parseQuotaOverrides,
  resolveQuotaLimits,
} from './quota-limits';

describe('quota limits', () => {
  it('returns the defaults when there are no overrides', () => {
    expect(resolveQuotaLimits(undefined).get('openrouter:*:REQUESTS')).toBe(40);
  });

  it('applies overrides that lower the defaults', () => {
    const limits = resolveQuotaLimits(
      '{"openrouter:*:REQUESTS":10,"groq:openai/gpt-oss-20b:TOKENS":0}',
    );

    expect(limits.get('openrouter:*:REQUESTS')).toBe(10);
    expect(limits.get('groq:openai/gpt-oss-20b:TOKENS')).toBe(0);
  });

  it('accepts an override equal to the default', () => {
    expect(() => parseQuotaOverrides('{"openrouter:*:REQUESTS":40}')).not.toThrow();
  });

  it.each([
    ['above the default', '{"openrouter:*:REQUESTS":41}'],
    ['for an unknown key', '{"groq:m:TOKENS":7}'],
    ['for the global app cap', '{"app:*:REQUESTS":1}'],
    ['above the maximum', `{"openrouter:*:REQUESTS":${MAX_QUOTA_VALUE + 1}}`],
  ])('rejects an override %s', (_name, raw) => {
    expect(() => parseQuotaOverrides(raw)).toThrow();
  });

  it('does not echo override values in the error message', () => {
    expect(() => parseQuotaOverrides('{"openrouter:*:REQUESTS":987654}')).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('987654') }),
    );
  });

  it('lists the overridden keys', () => {
    expect(overriddenQuotaKeys('{"openrouter:*:REQUESTS":1}')).toEqual(['openrouter:*:REQUESTS']);
    expect(overriddenQuotaKeys(undefined)).toEqual([]);
  });

  it.each(['[]', '"x"', '{"groq:REQUESTS":1}', '{"groq:m:BYTES":1}', '{"groq:m:TOKENS":1.5}'])(
    'rejects %s',
    (raw) => {
      expect(() => parseQuotaOverrides(raw)).toThrow();
    },
  );

  it('adds the global app cap, and nothing when it is not configured', () => {
    expect(resolveQuotaLimits(undefined, 300).get('app:*:REQUESTS')).toBe(300);
    expect(resolveQuotaLimits(undefined).has('app:*:REQUESTS')).toBe(false);
  });

  it('never lets overrides decide the global app cap', () => {
    expect(resolveQuotaLimits('{"openrouter:*:REQUESTS":1}', 300).get('app:*:REQUESTS')).toBe(300);
  });
});

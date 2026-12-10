import 'reflect-metadata';
import { validateEnv } from './env.validation';

const validEnv = { WEB_ORIGIN: 'http://localhost:3000', DATABASE_URL: 'postgresql://u:p@h:5432/d' };

describe('validateEnv', () => {
  it('accepts the minimum configuration and applies defaults', () => {
    const env = validateEnv(validEnv);

    expect(env.PORT).toBe(3001);
    expect(env.RATE_LIMIT_PER_IP_PER_HOUR).toBe(30);
    expect(env.APP_REQUESTS_PER_DAY).toBeUndefined();
    expect(env.QUOTA_OVERRIDES).toBeUndefined();
    expect(env.LLM_PROVIDERS).toBe('groq,gemini,openrouter');
    expect(env.LLM_TIMEOUT_MS).toBe(30_000);
    expect(env.LLM_MAX_TOKENS).toBe(600);
    expect(env.TRUST_PROXY_HOPS).toBe(0);
    expect(env.CHAT_RATE_LIMIT_PER_HOUR).toBe(20);
    expect(env.CHAT_MAX_CONCURRENT).toBe(10);
    expect(env.HINT_RATE_LIMIT_PER_HOUR).toBe(10);
  });

  it('parses HINT_RATE_LIMIT_PER_HOUR', () => {
    expect(
      validateEnv({ ...validEnv, HINT_RATE_LIMIT_PER_HOUR: '7' }).HINT_RATE_LIMIT_PER_HOUR,
    ).toBe(7);
  });

  it('parses CHAT_RATE_LIMIT_PER_HOUR and CHAT_MAX_CONCURRENT', () => {
    const env = validateEnv({
      ...validEnv,
      CHAT_RATE_LIMIT_PER_HOUR: '5',
      CHAT_MAX_CONCURRENT: '3',
    });

    expect(env.CHAT_RATE_LIMIT_PER_HOUR).toBe(5);
    expect(env.CHAT_MAX_CONCURRENT).toBe(3);
  });

  it('parses TRUST_PROXY_HOPS', () => {
    expect(validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '2' }).TRUST_PROXY_HOPS).toBe(2);
  });

  it('trims API keys (CRLF .env files)', () => {
    const env = validateEnv({ ...validEnv, GROQ_API_KEY: 'gsk_x\r', GEMINI_API_KEY: ' g ' });

    expect(env.GROQ_API_KEY).toBe('gsk_x');
    expect(env.GEMINI_API_KEY).toBe('g');
  });

  it.each([
    ['https://app.example.com/', 'https://app.example.com'],
    ['https://app.example.com/path?q=1', 'https://app.example.com'],
    ['http://localhost:3000/\r', 'http://localhost:3000'],
  ])('normalizes WEB_ORIGIN %s to an origin', (raw, origin) => {
    expect(validateEnv({ ...validEnv, WEB_ORIGIN: raw }).WEB_ORIGIN).toBe(origin);
  });

  it('parses the LLM settings', () => {
    const env = validateEnv({
      ...validEnv,
      LLM_PROVIDERS: 'gemini, groq',
      LLM_VERIFY_FREE_MODELS: 'false',
      LLM_TIMEOUT_MS: '5000',
      LLM_MAX_TOKENS: '300',
    });

    expect(env.LLM_PROVIDERS).toBe('gemini, groq');
    expect(env.LLM_VERIFY_FREE_MODELS).toBe(false);
    expect(env.LLM_TIMEOUT_MS).toBe(5000);
    expect(env.LLM_MAX_TOKENS).toBe(300);
  });

  it('defaults the per-client daily audio cap to 600 s and accepts up to 86400', () => {
    expect(validateEnv(validEnv).TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY).toBe(600);
    expect(
      validateEnv({ ...validEnv, TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY: '86400' })
        .TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY,
    ).toBe(86_400);
  });

  it('defaults the per-client daily text cap to 120 and accepts 1..10000', () => {
    expect(validateEnv(validEnv).CLIENT_TEXT_REQUESTS_PER_DAY).toBe(120);
    expect(
      validateEnv({ ...validEnv, CLIENT_TEXT_REQUESTS_PER_DAY: '10000' })
        .CLIENT_TEXT_REQUESTS_PER_DAY,
    ).toBe(10_000);
  });

  it('makes CLIENT_HASH_SECRET optional outside production and accepts 32+ characters', () => {
    expect(validateEnv(validEnv).CLIENT_HASH_SECRET).toBeUndefined();
    expect(validateEnv({ ...validEnv, NODE_ENV: 'test' }).CLIENT_HASH_SECRET).toBeUndefined();
    const secret = 'x'.repeat(32);
    expect(
      validateEnv({ ...validEnv, NODE_ENV: 'production', CLIENT_HASH_SECRET: secret })
        .CLIENT_HASH_SECRET,
    ).toBe(secret);
  });

  it('does not echo the CLIENT_HASH_SECRET value in the validation error', () => {
    expect(() => validateEnv({ ...validEnv, CLIENT_HASH_SECRET: 'tooshortsecret' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('tooshortsecret') }),
    );
  });

  it('does not verify free models by default under test (no network)', () => {
    expect(validateEnv(validEnv).LLM_VERIFY_FREE_MODELS).toBe(false);
  });

  it('converts numeric strings and treats blank values as unset', () => {
    const env = validateEnv({
      ...validEnv,
      PORT: '4000',
      APP_REQUESTS_PER_DAY: '',
      GROQ_API_KEY: '',
    });

    expect(env.PORT).toBe(4000);
    expect(env.APP_REQUESTS_PER_DAY).toBeUndefined();
    expect(env.GROQ_API_KEY).toBeUndefined();
  });

  it('accepts valid quota overrides', () => {
    const overrides = '{"groq:openai/gpt-oss-20b:REQUESTS":500}';

    expect(validateEnv({ ...validEnv, QUOTA_OVERRIDES: overrides }).QUOTA_OVERRIDES).toBe(
      overrides,
    );
  });

  it.each([
    ['missing DATABASE_URL', { WEB_ORIGIN: validEnv.WEB_ORIGIN }],
    ['invalid WEB_ORIGIN', { ...validEnv, WEB_ORIGIN: 'not a url' }],
    ['PORT below 1', { ...validEnv, PORT: '0' }],
    ['negative APP_REQUESTS_PER_DAY', { ...validEnv, APP_REQUESTS_PER_DAY: '-1' }],
    ['LLM_PROVIDERS with an unknown provider', { ...validEnv, LLM_PROVIDERS: 'groq,openai' }],
    ['LLM_VERIFY_FREE_MODELS not a boolean', { ...validEnv, LLM_VERIFY_FREE_MODELS: 'yes' }],
    ['LLM_TIMEOUT_MS too small', { ...validEnv, LLM_TIMEOUT_MS: '10' }],
    ['LLM_MAX_TOKENS above 4096', { ...validEnv, LLM_MAX_TOKENS: '5000' }],
    ['production without CLIENT_HASH_SECRET', { ...validEnv, NODE_ENV: 'production' }],
    [
      'production with a short CLIENT_HASH_SECRET',
      { ...validEnv, NODE_ENV: 'production', CLIENT_HASH_SECRET: 'short' },
    ],
    ['a short CLIENT_HASH_SECRET in dev', { ...validEnv, CLIENT_HASH_SECRET: 'short' }],
    ['client audio cap of 0', { ...validEnv, TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY: '0' }],
    [
      'client audio cap above a day',
      { ...validEnv, TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY: '86401' },
    ],
    ['client text cap of 0', { ...validEnv, CLIENT_TEXT_REQUESTS_PER_DAY: '0' }],
    ['client text cap above 10000', { ...validEnv, CLIENT_TEXT_REQUESTS_PER_DAY: '10001' }],
    ['QUOTA_OVERRIDES not JSON', { ...validEnv, QUOTA_OVERRIDES: 'nope' }],
    ['QUOTA_OVERRIDES unknown provider', { ...validEnv, QUOTA_OVERRIDES: '{"x:m:REQUESTS":1}' }],
    ['QUOTA_OVERRIDES negative value', { ...validEnv, QUOTA_OVERRIDES: '{"groq:m:TOKENS":-1}' }],
    [
      'QUOTA_OVERRIDES above the default',
      { ...validEnv, QUOTA_OVERRIDES: '{"openrouter:*:REQUESTS":41}' },
    ],
    ['QUOTA_OVERRIDES unknown key', { ...validEnv, QUOTA_OVERRIDES: '{"groq:m:TOKENS":1}' }],
    ['QUOTA_OVERRIDES app cap', { ...validEnv, QUOTA_OVERRIDES: '{"app:*:REQUESTS":1}' }],
    ['APP_REQUESTS_PER_DAY above 2e9', { ...validEnv, APP_REQUESTS_PER_DAY: '2000000001' }],
    ['CHAT_RATE_LIMIT_PER_HOUR below 1', { ...validEnv, CHAT_RATE_LIMIT_PER_HOUR: '0' }],
    ['HINT_RATE_LIMIT_PER_HOUR below 1', { ...validEnv, HINT_RATE_LIMIT_PER_HOUR: '0' }],
    ['CHAT_MAX_CONCURRENT below 1', { ...validEnv, CHAT_MAX_CONCURRENT: '0' }],
    ['CHAT_MAX_CONCURRENT not a number', { ...validEnv, CHAT_MAX_CONCURRENT: 'many' }],
    ['TRUST_PROXY_HOPS above 5', { ...validEnv, TRUST_PROXY_HOPS: '6' }],
    ['negative TRUST_PROXY_HOPS', { ...validEnv, TRUST_PROXY_HOPS: '-1' }],
  ])('rejects %s', (_name, env) => {
    expect(() => validateEnv(env)).toThrow('Invalid environment variables');
  });
});

import { BadRequestException, Logger } from '@nestjs/common';
import { resolveQuotaLimits } from '../quota/quota-limits';
import type { QuotaKey } from '../quota/quota.domain';
import type { QuotaRepository } from '../quota/quota.repository';
import { QuotaService } from '../quota/quota.service';
import { QuotaStoreUnavailableError } from '../quota/quota.errors';
import { ExhaustionRegistry } from './exhaustion-registry';
import { type ChainEntry, DEFAULT_CHAIN } from './free-models';
import {
  AllProvidersExhaustedError,
  ProviderRateLimitedError,
  ProviderUnavailableError,
} from './llm.errors';
import type { LlmProviderName } from './llm-providers';
import { LlmRouterService } from './llm-router.service';
import type {
  ChatCompletion,
  ChatInput,
  ChatStream,
  LlmProvider,
  ProviderChatRequest,
  RoutedChatCompletion,
} from './llm.types';

/** Scripted behavior of one call. */
interface Script {
  deltas?: string[];
  /** Thrown when the stream is opened, before any token. */
  failOnOpen?: Error;
  /** Thrown after the deltas, in the middle of the stream. */
  failAfterDeltas?: Error;
  completion?: ChatCompletion;
}

class FakeProvider implements LlmProvider {
  readonly requests: ProviderChatRequest[] = [];
  private readonly scripts: Script[];

  constructor(
    readonly name: LlmProviderName,
    ...scripts: Script[]
  ) {
    this.scripts = scripts;
  }

  async *chat(request: ProviderChatRequest): ChatStream {
    this.requests.push(request);
    const script = this.scripts.shift() ?? { deltas: ['ok'] };
    if (script.failOnOpen) {
      throw script.failOnOpen;
    }
    yield* script.deltas ?? ['ok'];
    if (script.failAfterDeltas) {
      throw script.failAfterDeltas;
    }
    return script.completion ?? { finishReason: 'stop', usage: usage(100) };
  }
}

function usage(total: number): ChatCompletion['usage'] {
  return { promptTokens: total - 10, completionTokens: 10, totalTokens: total };
}

/** In-memory stand-in for the PostgreSQL repository with the same accounting rules. */
class FakeQuotaRepository {
  readonly used = new Map<string, { reserved: number; consumed: number }>();

  tryReserve = jest.fn(
    async (p: QuotaKey & { day: string; amount: number; limit: number }): Promise<boolean> => {
      const key = `${p.provider}:${p.model}:${p.metric}`;
      const row = this.used.get(key) ?? { reserved: 0, consumed: 0 };
      if (row.reserved + row.consumed + p.amount > p.limit) {
        return false;
      }
      this.used.set(key, { ...row, reserved: row.reserved + p.amount });
      return true;
    },
  );

  settle = jest.fn(
    async (p: QuotaKey & { day: string; reserved: number; consumed: number }): Promise<void> => {
      const key = `${p.provider}:${p.model}:${p.metric}`;
      const row = this.used.get(key) ?? { reserved: 0, consumed: 0 };
      this.used.set(key, {
        reserved: Math.max(row.reserved - p.reserved, 0),
        consumed: row.consumed + p.consumed,
      });
    },
  );

  consumed(key: string): number {
    return this.used.get(key)?.consumed ?? 0;
  }

  reserved(key: string): number {
    return this.used.get(key)?.reserved ?? 0;
  }
}

const GROQ_ENTRY: ChainEntry = { provider: 'groq', model: 'openai/gpt-oss-20b' };
const GROQ_20B = 'groq:openai/gpt-oss-20b';
const GROQ_120B = 'groq:openai/gpt-oss-120b';
const GEMINI = 'gemini:gemini-3.5-flash-lite';
const OPENROUTER = 'openrouter:*';

const INPUT: ChatInput = { messages: [{ role: 'user', content: 'Hello there' }] };

interface Harness {
  router: LlmRouterService;
  repository: FakeQuotaRepository;
  registry: ExhaustionRegistry;
}

function build(
  providers: FakeProvider[],
  options: { overrides?: string; appCap?: number | null; chain?: typeof DEFAULT_CHAIN } = {},
): Harness {
  const repository = new FakeQuotaRepository();
  const appCap = options.appCap === null ? undefined : (options.appCap ?? 1000);
  const quota = new QuotaService(
    repository as unknown as QuotaRepository,
    resolveQuotaLimits(options.overrides, appCap),
  );
  const registry = new ExhaustionRegistry();
  const map = new Map(providers.map((p) => [p.name, p as LlmProvider]));
  const chain = (options.chain ?? DEFAULT_CHAIN).filter((entry) => map.has(entry.provider));
  return { router: new LlmRouterService(quota, registry, chain, map, 600), repository, registry };
}

async function collect(
  router: LlmRouterService,
  input: ChatInput = INPUT,
): Promise<{ text: string; completion: RoutedChatCompletion }> {
  const stream = router.chat(input);
  let text = '';
  for (;;) {
    const next = await stream.next();
    if (next.done) {
      return { text, completion: next.value };
    }
    text += next.value;
  }
}

describe('LlmRouterService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('answers with the first provider of the chain and settles real usage', async () => {
    const groq = new FakeProvider('groq', {
      deltas: ['Hel', 'lo'],
      completion: { finishReason: 'stop', usage: usage(120) },
    });
    const { router, repository } = build([groq, new FakeProvider('gemini')]);

    const { text, completion } = await collect(router);

    expect(text).toBe('Hello');
    expect(completion).toMatchObject({ provider: 'groq', model: 'openai/gpt-oss-20b' });
    expect(groq.requests[0]).toMatchObject({
      model: 'openai/gpt-oss-20b',
      maxTokens: 600,
      reasoningEffort: 'low',
    });
    expect(repository.consumed(`${GROQ_20B}:REQUESTS`)).toBe(1);
    expect(repository.consumed(`${GROQ_20B}:TOKENS`)).toBe(120);
    expect(repository.reserved(`${GROQ_20B}:TOKENS`)).toBe(0);
    expect(repository.consumed('app:*:REQUESTS')).toBe(1);
  });

  it('caps the requested max tokens at the configured limit', async () => {
    const groq = new FakeProvider('groq');
    const { router } = build([groq]);

    await collect(router, { ...INPUT, maxTokens: 5000 });
    await collect(router, { ...INPUT, maxTokens: 50 });

    expect(groq.requests.map((r) => r.maxTokens)).toEqual([600, 50]);
  });

  it('forwards temperature to the provider only when given', async () => {
    const groq = new FakeProvider('groq');
    const { router } = build([groq]);

    await collect(router, { ...INPUT, temperature: 0.5 });
    await collect(router, INPUT);

    expect(groq.requests[0]?.temperature).toBe(0.5);
    expect(groq.requests[1]).not.toHaveProperty('temperature');
  });

  it.each([
    [0, 1],
    [-3, 1],
    [12.9, 12],
    [Number.NaN, 600],
    [Number.POSITIVE_INFINITY, 600],
  ])('normalizes maxTokens %s to %s', async (requested, expected) => {
    const groq = new FakeProvider('groq');
    const { router } = build([groq]);

    await collect(router, { ...INPUT, maxTokens: requested });

    expect(groq.requests[0]?.maxTokens).toBe(expected);
  });

  it.each([
    ['no messages', { messages: [] }],
    ['a blank message', { messages: [{ role: 'user', content: '   ' }] }],
  ] as [string, ChatInput][])('rejects %s with a 400 before reserving quota', async (_n, input) => {
    const groq = new FakeProvider('groq');
    const { router, repository } = build([groq]);

    await expect(collect(router, input)).rejects.toBeInstanceOf(BadRequestException);

    expect(repository.tryReserve).not.toHaveBeenCalled();
    expect(groq.requests).toHaveLength(0);
  });

  it('does not send reasoning_effort to models that do not need it', async () => {
    const gemini = new FakeProvider('gemini');
    const { router } = build([gemini], { chain: DEFAULT_CHAIN });

    await collect(router);

    expect(gemini.requests[0]).not.toHaveProperty('reasoningEffort');
  });

  it('skips an entry whose quota budget is exhausted and releases what it reserved', async () => {
    const groq = new FakeProvider('groq');
    const gemini = new FakeProvider('gemini');
    const { router, repository } = build([groq, gemini], {
      overrides: `{"${GROQ_20B}:TOKENS":10,"${GROQ_120B}:REQUESTS":0}`,
    });

    const { completion } = await collect(router);

    expect(groq.requests).toHaveLength(0);
    expect(completion.provider).toBe('gemini');
    // The REQUESTS reservation of the 20b model was released when its TOKENS budget refused.
    expect(repository.reserved(`${GROQ_20B}:REQUESTS`)).toBe(0);
    expect(repository.consumed(`${GROQ_20B}:REQUESTS`)).toBe(0);
  });

  it('marks the entry exhausted on 429 and does not call it again until the wait is over', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-03-10T12:00:00.000Z'));
    const groq = new FakeProvider('groq', { failOnOpen: new ProviderRateLimitedError('groq', 30) });
    const gemini = new FakeProvider('gemini');
    const { router, registry } = build([groq, gemini], {
      overrides: `{"${GROQ_120B}:REQUESTS":0}`,
    });

    const first = await collect(router);
    const second = await collect(router);

    expect(first.completion.provider).toBe('gemini');
    expect(second.completion.provider).toBe('gemini');
    expect(groq.requests).toHaveLength(1);
    expect(registry.remainingSeconds(GROQ_ENTRY)).toBe(30);

    jest.setSystemTime(new Date('2026-03-10T12:00:31.000Z'));
    const third = await collect(router);
    expect(third.completion.provider).toBe('groq');
  });

  it('blocks a long 429 until the provider day resets', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-03-10T22:00:00.000Z'));
    const registry = new ExhaustionRegistry();

    registry.markExhausted(GROQ_ENTRY, 3600);

    // groq resets at 00:00 UTC: 2 hours, not the 1 hour of Retry-After.
    expect(registry.remainingSeconds(GROQ_ENTRY)).toBe(7200);
  });

  it.each([
    ['5xx', new ProviderUnavailableError('groq', 'HTTP 503')],
    ['timeout or network', new ProviderUnavailableError('groq', 'APIConnectionTimeoutError')],
  ])('falls back to the next entry on %s', async (_name, error) => {
    const groq = new FakeProvider('groq', { failOnOpen: error }, { failOnOpen: error });
    const gemini = new FakeProvider('gemini');
    const { router, repository } = build([groq, gemini]);

    const { completion } = await collect(router);

    expect(groq.requests).toHaveLength(2); // both groq models were tried
    expect(completion.provider).toBe('gemini');
    // The failed calls count as a request but release their tokens.
    expect(repository.consumed(`${GROQ_20B}:REQUESTS`)).toBe(1);
    expect(repository.consumed(`${GROQ_20B}:TOKENS`)).toBe(0);
    expect(repository.reserved(`${GROQ_20B}:TOKENS`)).toBe(0);
  });

  it('treats an answer without a single token as a failure and tries the next entry', async () => {
    const groq = new FakeProvider('groq', { deltas: [] }, { deltas: [] });
    const gemini = new FakeProvider('gemini');
    const { router } = build([groq, gemini]);

    const { text, completion } = await collect(router);

    expect(completion.provider).toBe('gemini');
    expect(text).toBe('ok');
  });

  it('propagates an error in the middle of the stream without falling back', async () => {
    const groq = new FakeProvider('groq', {
      deltas: ['Hel'],
      failAfterDeltas: new ProviderUnavailableError('groq', 'finish_reason error'),
    });
    const gemini = new FakeProvider('gemini');
    const { router, repository } = build([groq, gemini]);
    const stream = router.chat(INPUT);

    await expect(stream.next()).resolves.toEqual({ done: false, value: 'Hel' });
    await expect(stream.next()).rejects.toBeInstanceOf(ProviderUnavailableError);

    expect(gemini.requests).toHaveLength(0);
    // Usage unknown: what was reserved stays counted as consumed.
    expect(repository.reserved(`${GROQ_20B}:TOKENS`)).toBe(0);
    expect(repository.consumed(`${GROQ_20B}:TOKENS`)).toBeGreaterThan(0);
  });

  it('keeps the reservation as consumed when the provider reports no usage', async () => {
    const groq = new FakeProvider('groq', { completion: { finishReason: 'stop' } });
    const { router, repository } = build([groq]);

    await collect(router);

    expect(repository.consumed(`${GROQ_20B}:TOKENS`)).toBeGreaterThan(600);
  });

  it('settles when the consumer abandons the stream early', async () => {
    const groq = new FakeProvider('groq', { deltas: ['a', 'b', 'c'] });
    const { router, repository } = build([groq]);
    const stream = router.chat(INPUT);

    await stream.next();
    await stream.return({} as RoutedChatCompletion);

    expect(repository.reserved(`${GROQ_20B}:TOKENS`)).toBe(0);
    expect(repository.consumed(`${GROQ_20B}:REQUESTS`)).toBe(1);
  });

  it('throws AllProvidersExhaustedError with the shortest retryAfter when nothing can answer', async () => {
    const limited = new ProviderRateLimitedError('groq', 20);
    const groq = new FakeProvider('groq', { failOnOpen: limited }, { failOnOpen: limited });
    const gemini = new FakeProvider('gemini', {
      failOnOpen: new ProviderUnavailableError('gemini', 'HTTP 500'),
    });
    const openrouter = new FakeProvider('openrouter', {
      failOnOpen: new ProviderRateLimitedError('openrouter', 45),
    });
    const { router, repository } = build([groq, gemini, openrouter]);

    const error = await collect(router).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AllProvidersExhaustedError);
    expect((error as AllProvidersExhaustedError).retryAfter).toBe(20);
    expect(repository.reserved('app:*:REQUESTS')).toBe(0);
  });

  it('reports the time until the day reset when only quota budgets are exhausted', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-03-10T23:00:00.000Z'));
    const overrides = JSON.stringify({
      [`${GROQ_20B}:REQUESTS`]: 0,
      [`${GROQ_120B}:REQUESTS`]: 0,
      [`${GEMINI}:REQUESTS`]: 0,
      [`${OPENROUTER}:REQUESTS`]: 0,
    });
    const { router } = build(
      [new FakeProvider('groq'), new FakeProvider('gemini'), new FakeProvider('openrouter')],
      { overrides },
    );

    const error = await collect(router).catch((e: unknown) => e);

    // groq and openrouter reset at 00:00 UTC (3600 s); gemini at midnight Los Angeles (later).
    expect((error as AllProvidersExhaustedError).retryAfter).toBe(3600);
  });

  describe('global app cap', () => {
    it('refuses every call without calling any provider when APP_REQUESTS_PER_DAY is not set', async () => {
      const groq = new FakeProvider('groq');
      const { router } = build([groq], { appCap: null });

      await expect(collect(router)).rejects.toBeInstanceOf(AllProvidersExhaustedError);
      expect(groq.requests).toHaveLength(0);
    });

    it('refuses calls once the daily cap is reached', async () => {
      const groq = new FakeProvider('groq');
      const { router } = build([groq], { appCap: 2 });

      await collect(router);
      await collect(router);

      await expect(collect(router)).rejects.toBeInstanceOf(AllProvidersExhaustedError);
      expect(groq.requests).toHaveLength(2);
    });

    it('does not spend the cap when no provider was even called', async () => {
      const { router, repository } = build([new FakeProvider('groq')], {
        overrides: `{"${GROQ_20B}:REQUESTS":0,"${GROQ_120B}:REQUESTS":0}`,
      });

      await expect(collect(router)).rejects.toBeInstanceOf(AllProvidersExhaustedError);

      expect(repository.consumed('app:*:REQUESTS')).toBe(0);
    });
  });

  it('fails closed with QuotaStoreUnavailableError when the quota store is down', async () => {
    const groq = new FakeProvider('groq');
    const { router, repository } = build([groq]);
    repository.tryReserve.mockRejectedValue(new Error('db down'));

    await expect(collect(router)).rejects.toBeInstanceOf(QuotaStoreUnavailableError);
    expect(groq.requests).toHaveLength(0);
  });

  it('logs neither prompt content nor keys', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn');
    const log = jest.spyOn(Logger.prototype, 'log');
    const secret = 'MY-SECRET-PROMPT';
    const groq = new FakeProvider('groq', {
      failOnOpen: new ProviderUnavailableError('groq', 'HTTP 500'),
    });
    const { router } = build([groq]);

    await collect(router, { messages: [{ role: 'user', content: secret }] });

    const logged = [...warn.mock.calls, ...log.mock.calls].flat().join(' ');
    expect(logged).not.toContain(secret);
  });
});

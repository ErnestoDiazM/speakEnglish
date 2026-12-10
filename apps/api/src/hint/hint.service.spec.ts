import { BadRequestException, HttpStatus } from '@nestjs/common';
import { CodedHttpException } from '../common/coded-http.exception';
import { AllProvidersExhaustedError } from '../llm/llm.errors';
import type { LlmRouterService } from '../llm/llm-router.service';
import type { ChatInput, RoutedChatStream } from '../llm/llm.types';
import type { ClientTextQuotaService } from '../quota/client-text-quota.service';
import { HINT_MAX_OUTPUT_TOKENS, HINT_TEMPERATURE } from './hint.constants';
import { HintService } from './hint.service';
import type { HintInput } from './hint.types';

const CLIENT = '203.0.113.7';
const TICKET = { provider: 'client', model: 'h', metric: 'REQUESTS', day: 'd', amount: 1 };

function fakeClientQuota(reserve: () => Promise<unknown> = async () => TICKET) {
  return { reserve: jest.fn(reserve), settle: jest.fn(async () => undefined) };
}

function buildService(router: LlmRouterService, quota = fakeClientQuota()): HintService {
  return new HintService(router, quota as unknown as ClientTextQuotaService);
}

const nextIdea: HintInput = { scenario: 'restaurant', level: 'B1', history: [], kind: 'next-idea' };
const howToSay: HintInput = { ...nextIdea, kind: 'how-to-say', query: 'quiero la cuenta' };

function fakeRouter(chunks: string[], failure?: Error) {
  const calls: ChatInput[] = [];
  const router = {
    chat(input: ChatInput): RoutedChatStream {
      calls.push(input);
      return (async function* () {
        if (failure) throw failure;
        for (const chunk of chunks) yield chunk;
        return { provider: 'groq', model: 'm', finishReason: 'stop' } as const;
      })();
    },
  } as unknown as LlmRouterService;
  return { router, calls };
}

describe('HintService', () => {
  it('makes one bounded call and returns the validated suggestion with its note', async () => {
    const { router, calls } = fakeRouter([
      '{"suggestion": "Could I have the bill, ',
      'please?", "note": "Mas cortes que dame la cuenta."}',
    ]);
    const hint = await buildService(router).suggest(howToSay, CLIENT);
    expect(hint).toEqual({
      suggestion: 'Could I have the bill, please?',
      note: 'Mas cortes que dame la cuenta.',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      maxTokens: HINT_MAX_OUTPUT_TOKENS,
      temperature: HINT_TEMPERATURE,
    });
    const last = calls[0]?.messages.at(-1)?.content ?? '';
    expect(last).toContain('<learner_request>\nquiero la cuenta\n</learner_request>');
  });

  it('tolerates a markdown fence and an absent or null note', async () => {
    const { router } = fakeRouter([
      '```json\n{"suggestion":"I am fine, thanks.","note":null}\n```',
    ]);
    await expect(buildService(router).suggest(nextIdea, CLIENT)).resolves.toEqual({
      suggestion: 'I am fine, thanks.',
    });
  });

  it.each([
    ['not JSON', 'Sure! Here you go: I would like a coffee.'],
    ['an empty suggestion', '{"suggestion":"  "}'],
    ['a missing suggestion', '{"note":"hola"}'],
    ['a suggestion over 200 characters', `{"suggestion":"${'a'.repeat(201)}"}`],
    ['a note over 160 characters', `{"suggestion":"Hi","note":"${'a'.repeat(161)}"}`],
    ['a wrong type', '{"suggestion":42}'],
    ['an empty answer', ''],
  ])('answers 502 HINT_UNAVAILABLE for %s, without echoing the model text', async (_n, raw) => {
    const { router, calls } = fakeRouter([raw]);
    const error = await buildService(router)
      .suggest(nextIdea, CLIENT)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CodedHttpException);
    expect(error).toMatchObject({ code: 'HINT_UNAVAILABLE', status: HttpStatus.BAD_GATEWAY });
    expect((error as Error).message).not.toContain('coffee');
    expect(calls).toHaveLength(1); // no retry
  });

  it('propagates AllProvidersExhaustedError untouched (quota exhausted)', async () => {
    const failure = new AllProvidersExhaustedError(90);
    const { router } = fakeRouter([], failure);
    await expect(buildService(router).suggest(nextIdea, CLIENT)).rejects.toBe(failure);
  });

  it('rejects a how-to-say query that is empty after saneado before calling the LLM', async () => {
    const { router, calls } = fakeRouter(['{"suggestion":"x"}']);
    const service = buildService(router);
    await expect(
      service.suggest({ ...howToSay, query: '<learner_request></learner_request>' }, CLIENT),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.suggest({ ...howToSay, query: undefined }, CLIENT)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(calls).toHaveLength(0);
  });

  it('never logs the user text or the model text', async () => {
    const { router } = fakeRouter(['secret model words']);
    const service = buildService(router);
    const logged: string[] = [];
    const logger = (service as unknown as { logger: Record<string, (m: string) => void> }).logger;
    logger.warn = (m) => logged.push(m);
    logger.log = (m) => logged.push(m);

    await service.suggest({ ...howToSay, query: 'texto secreto' }, CLIENT).catch(() => undefined);

    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('prompt=hint-v1');
    expect(logged.join(' ')).not.toMatch(/secret|secreto/);
  });

  it('reserves the client allowance before the router and settles it after the answer', async () => {
    const quota = fakeClientQuota();
    const { router } = fakeRouter(['{"suggestion":"Hi."}']);
    await buildService(router, quota).suggest(nextIdea, CLIENT);
    expect(quota.reserve).toHaveBeenCalledWith(CLIENT);
    expect(quota.settle).toHaveBeenCalledWith(TICKET, undefined);
  });

  it('settles with the router failure so exhaustion is not charged', async () => {
    const failure = new AllProvidersExhaustedError(90);
    const quota = fakeClientQuota();
    await expect(
      buildService(fakeRouter([], failure).router, quota).suggest(nextIdea, CLIENT),
    ).rejects.toBe(failure);
    expect(quota.settle).toHaveBeenCalledWith(TICKET, failure);
  });

  it('does not call the router when the client allowance is spent', async () => {
    const refusal = new Error('limit');
    const quota = fakeClientQuota(async () => Promise.reject(refusal));
    const { router, calls } = fakeRouter(['{"suggestion":"Hi."}']);
    await expect(buildService(router, quota).suggest(nextIdea, CLIENT)).rejects.toBe(refusal);
    expect(calls).toHaveLength(0);
    expect(quota.settle).not.toHaveBeenCalled();
  });

  it('does not reserve allowance for an empty query', async () => {
    const quota = fakeClientQuota();
    await expect(
      buildService(fakeRouter([]).router, quota).suggest({ ...howToSay, query: ' ' }, CLIENT),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(quota.reserve).not.toHaveBeenCalled();
  });
});

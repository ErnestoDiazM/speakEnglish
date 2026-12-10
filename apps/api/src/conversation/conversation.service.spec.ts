import type { TutorStreamEvent } from '@speak/shared';
import { AllProvidersExhaustedError } from '../llm/llm.errors';
import type { LlmRouterService } from '../llm/llm-router.service';
import type { ChatInput, RoutedChatStream } from '../llm/llm.types';
import { MAX_OUTPUT_TOKENS } from './conversation.constants';
import type { ClientTextQuotaService } from '../quota/client-text-quota.service';
import { ConversationService } from './conversation.service';

const CLIENT = '203.0.113.7';

function fakeClientQuota(reserve: () => Promise<unknown> = async () => TICKET) {
  return { reserve: jest.fn(reserve), settle: jest.fn(async () => undefined) };
}
const TICKET = { provider: 'client', model: 'h', metric: 'REQUESTS', day: 'd', amount: 1 };

function buildService(router: LlmRouterService, quota = fakeClientQuota()): ConversationService {
  return new ConversationService(router, quota as unknown as ClientTextQuotaService);
}

const input = {
  scenario: 'small-talk',
  level: 'B1',
  history: [],
  userText: 'I has a dog',
} as const;
const json = JSON.stringify({
  original: 'I has a dog',
  corrected: 'I have a dog',
  changes: [{ from: 'has', to: 'have', explanation: 'Con "I" se usa "have".' }],
  isCorrect: false,
});

function fakeRouter(chunks: string[], failAfter?: Error) {
  const calls: ChatInput[] = [];
  const router = {
    chat(i: ChatInput): RoutedChatStream {
      calls.push(i);
      return (async function* () {
        for (const c of chunks) yield c;
        if (failAfter) throw failAfter;
        return { provider: 'groq', model: 'm', finishReason: 'stop' } as const;
      })();
    },
  } as unknown as LlmRouterService;
  return { router, calls };
}

async function collect(gen: AsyncGenerator<TutorStreamEvent>) {
  const events: TutorStreamEvent[] = [];
  for await (const e of gen) events.push(e);
  return events;
}

describe('ConversationService', () => {
  it('streams deltas, then corrections, then done, with one bounded LLM call', async () => {
    const { router, calls } = fakeRouter([
      'That is great! ',
      'What breed?\n<<<CORR',
      `ECTIONS>>>\n${json}`,
    ]);
    const events = await collect(buildService(router).reply(input, CLIENT));
    expect(events.map((e) => e.type)).toEqual(['delta', 'delta', 'corrections', 'done']);
    const text = events.flatMap((e) => (e.type === 'delta' ? [e.text] : [])).join('');
    expect(text).toBe('That is great! What breed?');
    expect(events[2]).toMatchObject({ type: 'corrections', corrections: { isCorrect: false } });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.maxTokens).toBe(MAX_OUTPUT_TOKENS);
    expect(calls[0]?.messages.at(-1)?.content).toContain('I has a dog');
  });

  it('emits corrections null when the model omits the delimiter', async () => {
    const { router } = fakeRouter(['Only a reply.']);
    const events = await collect(buildService(router).reply(input, CLIENT));
    expect(events).toEqual([
      { type: 'delta', text: 'Only a reply.' },
      { type: 'corrections', corrections: null },
      { type: 'done' },
    ]);
  });

  it('propagates provider errors untouched', async () => {
    const err = new AllProvidersExhaustedError(60);
    const { router } = fakeRouter([], err);
    await expect(collect(buildService(router).reply(input, CLIENT))).rejects.toBe(err);
  });
});

describe('ConversationService quota safety and history', () => {
  it('closes the inner router stream when reply() is returned early', async () => {
    let innerFinallyRan = false;
    const router = {
      chat(): RoutedChatStream {
        return (async function* () {
          try {
            yield 'Hello there, ';
            yield 'friend! ';
            return { provider: 'groq', model: 'm', finishReason: 'stop' } as const;
          } finally {
            innerFinallyRan = true;
          }
        })();
      },
    } as unknown as LlmRouterService;
    const reply = buildService(router).reply(input, CLIENT);

    const first = await reply.next();
    expect(first.value).toMatchObject({ type: 'delta' });
    expect(innerFinallyRan).toBe(false);
    await reply.return();

    expect(innerFinallyRan).toBe(true);
  });

  const turn = (role: 'user' | 'tutor', text: string) => ({ role, text }) as const;

  it.each([
    ['repeats a role', [turn('user', 'a'), turn('user', 'b')]],
    ['has only tutor turns', [turn('tutor', 'a'), turn('tutor', 'b')]],
    [
      'breaks alternation after trimming',
      [turn('user', 'a'), turn('tutor', 'b'), turn('tutor', 'c')],
    ],
  ])('drops a history that %s', async (_name, history) => {
    const { router, calls } = fakeRouter(['ok']);
    await collect(buildService(router).reply({ ...input, history }, CLIENT));
    expect(calls[0]?.messages).toHaveLength(2); // system + userText only
  });

  it.each([
    [
      'a leading tutor greeting',
      [turn('tutor', 'Welcome'), turn('user', 'hi'), turn('tutor', 'Hey')],
    ],
    ['a trailing user turn', [turn('user', 'hi'), turn('tutor', 'Hey'), turn('user', 'again')]],
  ])('trims %s and keeps the rest', async (_name, history) => {
    const { router, calls } = fakeRouter(['ok']);
    await collect(buildService(router).reply({ ...input, history }, CLIENT));
    expect(calls[0]?.messages).toHaveLength(4); // system + user/tutor pair + userText
  });

  it('keeps a well-formed alternating history', async () => {
    const { router, calls } = fakeRouter(['ok']);
    const history = [turn('user', 'hi'), turn('tutor', 'Hello!')];
    await collect(buildService(router).reply({ ...input, history }, CLIENT));
    expect(calls[0]?.messages).toHaveLength(4);
  });
});

describe('ConversationService client allowance', () => {
  it('reserves before the router, settles after a good turn and never calls the router when refused', async () => {
    const quota = fakeClientQuota();
    const { router, calls } = fakeRouter(['ok']);
    await collect(buildService(router, quota).reply(input, CLIENT));
    expect(quota.reserve).toHaveBeenCalledWith(CLIENT);
    expect(quota.settle).toHaveBeenCalledWith(TICKET, undefined);

    const refusal = new Error('limit');
    const refused = fakeClientQuota(async () => Promise.reject(refusal));
    const second = fakeRouter(['ok']);
    await expect(collect(buildService(second.router, refused).reply(input, CLIENT))).rejects.toBe(
      refusal,
    );
    expect(second.calls).toHaveLength(0);
    expect(refused.settle).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  it('settles with the router failure, and when the consumer leaves early', async () => {
    const err = new AllProvidersExhaustedError(60);
    const quota = fakeClientQuota();
    await expect(
      collect(buildService(fakeRouter([], err).router, quota).reply(input, CLIENT)),
    ).rejects.toBe(err);
    expect(quota.settle).toHaveBeenCalledWith(TICKET, err);

    const early = fakeClientQuota();
    const reply = buildService(fakeRouter(['Hello ', 'there']).router, early).reply(input, CLIENT);
    await reply.next();
    await reply.return();
    expect(early.settle).toHaveBeenCalledWith(TICKET, undefined);
  });
});

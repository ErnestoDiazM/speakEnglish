import nock from 'nock';
import { ProviderRateLimitedError, ProviderUnavailableError } from './llm.errors';
import type { ChatStream, ProviderChatRequest } from './llm.types';
import { OpenAiCompatibleProvider, parseRetryAfter } from './openai-compatible.provider';

const BASE_URL = 'http://llm.test/openai/v1';

const REQUEST: ProviderChatRequest = {
  model: 'openai/gpt-oss-20b',
  messages: [
    { role: 'system', content: 'Be brief.' },
    { role: 'user', content: 'Hi' },
  ],
  maxTokens: 50,
  reasoningEffort: 'low',
};

function sse(...events: unknown[]): string {
  return [...events.map((e) => `data: ${JSON.stringify(e)}\n\n`), 'data: [DONE]\n\n'].join('');
}

function chunk(delta: string, finishReason: string | null = null): object {
  return {
    id: 'c1',
    object: 'chat.completion.chunk',
    created: 1,
    model: 'm',
    choices: [{ index: 0, delta: { content: delta }, finish_reason: finishReason }],
  };
}

async function drain(stream: ChatStream): Promise<{ text: string; completion: unknown }> {
  let text = '';
  for (;;) {
    const next = await stream.next();
    if (next.done) {
      return { text, completion: next.value };
    }
    text += next.value;
  }
}

describe('OpenAiCompatibleProvider', () => {
  const provider = new OpenAiCompatibleProvider({
    name: 'groq',
    baseURL: BASE_URL,
    apiKey: 'test-key-not-real',
    timeoutMs: 2000,
  });

  afterEach(() => {
    nock.cleanAll();
  });

  it('streams deltas, sends the expected body and maps usage', async () => {
    let body: Record<string, unknown> = {};
    // reqheaders makes the interceptor match only if the key is sent as a Bearer token.
    nock('http://llm.test', { reqheaders: { authorization: 'Bearer test-key-not-real' } })
      .post('/openai/v1/chat/completions', (b: Record<string, unknown>) => {
        body = b;
        return true;
      })
      .reply(() => {
        return [
          200,
          sse(chunk('Hel'), chunk('lo', 'stop'), {
            id: 'c1',
            object: 'chat.completion.chunk',
            created: 1,
            model: 'm',
            choices: [],
            usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 },
          }),
          { 'content-type': 'text/event-stream' },
        ];
      });

    const { text, completion } = await drain(provider.chat(REQUEST));

    expect(text).toBe('Hello');
    expect(completion).toEqual({
      finishReason: 'stop',
      usage: { promptTokens: 12, completionTokens: 3, totalTokens: 15 },
    });
    expect(body).toMatchObject({
      model: 'openai/gpt-oss-20b',
      max_tokens: 50,
      stream: true,
      stream_options: { include_usage: true },
      reasoning_effort: 'low',
      messages: [
        { role: 'system', content: 'Be brief.' },
        { role: 'user', content: 'Hi' },
      ],
    });
  });

  it('omits reasoning_effort when the request has none', async () => {
    let body: Record<string, unknown> = {};
    nock('http://llm.test')
      .post('/openai/v1/chat/completions', (b: Record<string, unknown>) => {
        body = b;
        return true;
      })
      .reply(200, sse(chunk('ok', 'stop')), { 'content-type': 'text/event-stream' });

    await drain(provider.chat({ ...REQUEST, reasoningEffort: undefined }));

    expect(body).not.toHaveProperty('reasoning_effort');
  });

  it('sends temperature only when the request has one', async () => {
    const bodies: Record<string, unknown>[] = [];
    nock('http://llm.test')
      .post('/openai/v1/chat/completions', (b: Record<string, unknown>) => {
        bodies.push(b);
        return true;
      })
      .times(2)
      .reply(200, sse(chunk('ok', 'stop')), { 'content-type': 'text/event-stream' });

    await drain(provider.chat({ ...REQUEST, temperature: 0.7 }));
    await drain(provider.chat(REQUEST));

    expect(bodies[0]).toMatchObject({ temperature: 0.7 });
    expect(bodies[1]).not.toHaveProperty('temperature');
  });

  it('reports no usage when the provider omits it', async () => {
    nock('http://llm.test')
      .post('/openai/v1/chat/completions')
      .reply(200, sse(chunk('ok', 'stop')), { 'content-type': 'text/event-stream' });

    const { completion } = await drain(provider.chat(REQUEST));

    expect(completion).toEqual({ finishReason: 'stop' });
  });

  it('maps 429 with Retry-After to ProviderRateLimitedError', async () => {
    nock('http://llm.test')
      .post('/openai/v1/chat/completions')
      .reply(429, { error: { message: 'slow down' } }, { 'retry-after': '17' });

    const error = await drain(provider.chat(REQUEST)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ProviderRateLimitedError);
    expect((error as ProviderRateLimitedError).retryAfter).toBe(17);
  });

  it('maps 429 without Retry-After to an unknown wait', async () => {
    nock('http://llm.test').post('/openai/v1/chat/completions').reply(429, {});

    const error = await drain(provider.chat(REQUEST)).catch((e: unknown) => e);

    expect((error as ProviderRateLimitedError).retryAfter).toBeUndefined();
  });

  it.each([500, 503, 401, 404])('maps HTTP %s to ProviderUnavailableError', async (status) => {
    nock('http://llm.test').post('/openai/v1/chat/completions').reply(status, {});

    await expect(drain(provider.chat(REQUEST))).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it('maps a network failure to ProviderUnavailableError', async () => {
    nock('http://llm.test').post('/openai/v1/chat/completions').replyWithError('socket hang up');

    await expect(drain(provider.chat(REQUEST))).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it('treats a 200 without choices as a failure', async () => {
    nock('http://llm.test')
      .post('/openai/v1/chat/completions')
      .reply(
        200,
        sse({ id: 'c1', object: 'chat.completion.chunk', created: 1, model: 'm', choices: [] }),
        {
          'content-type': 'text/event-stream',
        },
      );

    await expect(drain(provider.chat(REQUEST))).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it('fails a stream that ends with finish_reason "error" after some text', async () => {
    nock('http://llm.test')
      .post('/openai/v1/chat/completions')
      .reply(200, sse(chunk('Hel'), chunk('', 'error')), { 'content-type': 'text/event-stream' });
    const stream = provider.chat(REQUEST);

    await expect(stream.next()).resolves.toEqual({ done: false, value: 'Hel' });
    await expect(stream.next()).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it('does not leak the API key in error messages', async () => {
    nock('http://llm.test').post('/openai/v1/chat/completions').reply(401, {});

    const error = await drain(provider.chat(REQUEST)).catch((e: unknown) => e);

    expect(String(error)).not.toContain('test-key-not-real');
  });
});

describe('parseRetryAfter', () => {
  it('reads seconds, rounding up', () => {
    expect(parseRetryAfter(new Headers({ 'retry-after': '2.2' }))).toBe(3);
  });

  it('reads an HTTP date', () => {
    const now = Date.parse('2026-03-10T12:00:00Z');

    expect(
      parseRetryAfter(new Headers({ 'retry-after': 'Tue, 10 Mar 2026 12:00:45 GMT' }), now),
    ).toBe(45);
  });

  it.each([undefined, new Headers(), new Headers({ 'retry-after': 'soon' })])(
    'returns undefined for %s',
    (headers) => {
      expect(parseRetryAfter(headers)).toBeUndefined();
    },
  );
});

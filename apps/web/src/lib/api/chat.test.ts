import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import { parseTutorEvent, streamChat, type ChatRequest, type SessionCredentials } from './chat';
import { frame, jsonResponse, mockFetch, sseResponse } from './test-helpers';

const request: ChatRequest = { scenario: 'small-talk', level: 'B1', history: [], userText: 'Hi' };
const session: SessionCredentials = {
  sessionId: '6f1c2b8e-0d3a-4c1e-9b7a-2f5d8e1a4c33',
  token: 'tok_abc-123',
};
const corrections = {
  original: 'I am agree',
  corrected: 'I agree',
  changes: [{ from: 'am agree', to: 'agree', explanation: 'No se usa "am" con agree.' }],
  isCorrect: false,
};

async function collect(source: AsyncIterable<unknown>) {
  const out: unknown[] = [];
  for await (const event of source) out.push(event);
  return out;
}

describe('parseTutorEvent', () => {
  it('valida cada tipo de evento', () => {
    expect(parseTutorEvent({ event: 'delta', data: '{"text":"Hi"}' })).toEqual({
      type: 'delta',
      text: 'Hi',
    });
    expect(parseTutorEvent({ event: 'done', data: '{}' })).toEqual({ type: 'done' });
    expect(parseTutorEvent({ event: 'corrections', data: '{"corrections":null}' })).toEqual({
      type: 'corrections',
      corrections: null,
    });
    expect(
      parseTutorEvent({ event: 'error', data: '{"code":"QUOTA_EXHAUSTED","message":"m"}' }),
    ).toEqual({ type: 'error', code: 'QUOTA_EXHAUSTED' });
  });

  it('ignora eventos desconocidos o malformados', () => {
    expect(parseTutorEvent({ event: 'ping', data: '{}' })).toBeNull();
    expect(parseTutorEvent({ event: 'delta', data: 'no json' })).toBeNull();
    expect(parseTutorEvent({ event: 'delta', data: '{"text":5}' })).toBeNull();
    expect(parseTutorEvent({ event: 'error', data: '{}' })).toBeNull();
    expect(
      parseTutorEvent({ event: 'corrections', data: '{"corrections":{"original":1}}' }),
    ).toBeNull();
  });
});

describe('streamChat', () => {
  it('entrega los eventos en orden y termina en done', async () => {
    const wire = frame('delta', { text: 'Nice ' }) + frame('delta', { text: 'to meet you.' });
    const { fetch, calls } = mockFetch(
      // Corta a mitad de un evento para probar el reensamblado.
      sseResponse([
        wire.slice(0, 30),
        wire.slice(30),
        frame('corrections', { corrections }),
        frame('done', {}),
      ]),
    );
    const events = await collect(
      streamChat(request, session, new AbortController().signal, { fetch, baseUrl: 'http://api' }),
    );
    expect(events).toEqual([
      { type: 'delta', text: 'Nice ' },
      { type: 'delta', text: 'to meet you.' },
      { type: 'corrections', corrections },
      { type: 'done' },
    ]);
    expect(calls[0]?.url).toBe('http://api/api/chat');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      ...request,
      sessionId: session.sessionId,
    });
    expect(calls[0]?.init.headers).toMatchObject({ 'x-session-token': session.token });
    expect(calls[0]?.init.credentials).toBeUndefined();
  });

  it('sin sesion (null) no envia sessionId ni la cabecera del token', async () => {
    const { fetch, calls } = mockFetch(sseResponse([frame('done', {})]));
    const events = await collect(
      streamChat(request, null, new AbortController().signal, { fetch, baseUrl: 'http://api' }),
    );
    expect(events).toEqual([{ type: 'done' }]);
    const body = JSON.parse(String(calls[0]?.init.body)) as Record<string, unknown>;
    expect(body).toEqual(request);
    expect(body).not.toHaveProperty('sessionId');
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(Object.keys(headers).map((name) => name.toLowerCase())).not.toContain('x-session-token');
    expect(headers).toMatchObject({ Accept: 'text/event-stream' });
  });

  it('entrega el evento error del servidor y termina', async () => {
    const { fetch } = mockFetch(
      sseResponse([
        frame('delta', { text: 'Hel' }),
        frame('error', { code: 'INTERNAL_ERROR', message: 'm' }),
        frame('delta', { text: 'x' }),
      ]),
    );
    const events = await collect(
      streamChat(request, session, new AbortController().signal, { fetch }),
    );
    expect(events.at(-1)).toEqual({ type: 'error', code: 'INTERNAL_ERROR' });
    expect(events).toHaveLength(2);
  });

  it('un evento con corrections invalido se ignora', async () => {
    const { fetch } = mockFetch(
      sseResponse([frame('corrections', { corrections: { original: 3 } }), frame('done', {})]),
    );
    expect(
      await collect(streamChat(request, session, new AbortController().signal, { fetch })),
    ).toEqual([{ type: 'done' }]);
  });

  it('un 429 antes del stream lanza ApiError con code y Retry-After', async () => {
    const { fetch } = mockFetch(
      jsonResponse(
        { code: 'QUOTA_EXHAUSTED', message: 'x' },
        { status: 429, headers: { 'Retry-After': '30' } },
      ),
    );
    await expect(
      collect(streamChat(request, session, new AbortController().signal, { fetch })),
    ).rejects.toMatchObject({
      status: 429,
      code: 'QUOTA_EXHAUSTED',
      retryAfterSeconds: 30,
    });
  });

  it('un stream que se cierra sin done es un corte', async () => {
    const { fetch } = mockFetch(sseResponse([frame('delta', { text: 'Hel' })]));
    await expect(
      collect(streamChat(request, session, new AbortController().signal, { fetch })),
    ).rejects.toMatchObject({
      code: 'STREAM_INTERRUPTED',
    });
  });

  it('un fallo de red es ApiError status 0; un abort se propaga tal cual', async () => {
    await expect(
      collect(
        streamChat(request, session, new AbortController().signal, mockFetch(new TypeError('x'))),
      ),
    ).rejects.toBeInstanceOf(ApiError);
    const abort = new DOMException('abort', 'AbortError');
    await expect(
      collect(streamChat(request, session, new AbortController().signal, mockFetch(abort))),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});

import type { SessionSummary } from '@speak/shared';
import { describe, expect, it } from 'vitest';
import type { SessionCredentials } from './chat';
import { createSession, deleteSession, requestSummary, requestSummaryWithRetry } from './sessions';
import { jsonResponse, mockFetch } from './test-helpers';

const session: SessionCredentials = {
  sessionId: '6f1c2b8e-0d3a-4c1e-9b7a-2f5d8e1a4c33',
  token: 'tok_abc-123',
};
const baseUrl = 'http://api';

const summary: SessionSummary = {
  source: 'llm',
  turns: 3,
  adjustedTurns: 2,
  achievements: ['Mantuviste la conversación.'],
  recurringErrors: [
    {
      pattern: 'Preposición con "new"',
      explanation: 'Con "new" se usa "to".',
      examples: [{ from: 'new in', to: 'new to' }],
    },
  ],
  practicePhrases: ['I am new to this.', 'I work as a developer.', 'I like solving problems.'],
  suggestedLevel: null,
};

describe('createSession', () => {
  it('envia escenario y nivel, sin credentials, y devuelve id y token', async () => {
    const { fetch, calls } = mockFetch(jsonResponse(session, { status: 201 }));
    const result = await createSession({ scenario: 'small-talk', level: 'B1' }, undefined, {
      fetch,
      baseUrl,
    });
    expect(result).toEqual(session);
    expect(calls[0]?.url).toBe('http://api/api/sessions');
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.credentials).toBeUndefined();
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      scenario: 'small-talk',
      level: 'B1',
    });
  });

  it('una respuesta sin token es INVALID_RESPONSE', async () => {
    const { fetch } = mockFetch(jsonResponse({ sessionId: session.sessionId }, { status: 201 }));
    await expect(
      createSession({ scenario: 'small-talk', level: 'B1' }, undefined, { fetch }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('un 429 por limite diario conserva codigo y Retry-After', async () => {
    const { fetch } = mockFetch(
      jsonResponse(
        { code: 'CLIENT_DAILY_LIMIT', message: 'x' },
        { status: 429, headers: { 'Retry-After': '3600' } },
      ),
    );
    await expect(
      createSession({ scenario: 'small-talk', level: 'B1' }, undefined, { fetch }),
    ).rejects.toMatchObject({ status: 429, code: 'CLIENT_DAILY_LIMIT', retryAfterSeconds: 3600 });
  });

  it('un fallo de red es ApiError status 0', async () => {
    await expect(
      createSession(
        { scenario: 'small-talk', level: 'B1' },
        undefined,
        mockFetch(new TypeError('x')),
      ),
    ).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});

describe('requestSummary', () => {
  it('manda el token en la cabecera, sin credentials, y valida la respuesta con zod', async () => {
    const { fetch, calls } = mockFetch(jsonResponse(summary));
    expect(await requestSummary(session, undefined, { fetch, baseUrl })).toEqual(summary);
    expect(calls[0]?.url).toBe(`http://api/api/sessions/${session.sessionId}/summary`);
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.headers).toEqual({ 'x-session-token': session.token });
    expect(calls[0]?.init.credentials).toBeUndefined();
  });

  it('una respuesta fuera del esquema es INVALID_RESPONSE', async () => {
    for (const body of [{ ...summary, source: 'otro' }, { ...summary, turns: -1 }, null, 'hola']) {
      const { fetch } = mockFetch(jsonResponse(body));
      await expect(requestSummary(session, undefined, { fetch })).rejects.toMatchObject({
        code: 'INVALID_RESPONSE',
      });
    }
  });

  it.each([
    [404, 'SESSION_NOT_FOUND'],
    [409, 'SESSION_EMPTY'],
    [409, 'SESSION_CLOSED'],
  ])('un %i %s se convierte en ApiError con su codigo', async (status, code) => {
    const { fetch } = mockFetch(jsonResponse({ code, message: 'x' }, { status }));
    await expect(requestSummary(session, undefined, { fetch })).rejects.toMatchObject({
      status,
      code,
    });
  });
});

describe('deleteSession', () => {
  it('manda DELETE con el token en la cabecera', async () => {
    const { fetch, calls } = mockFetch(new Response(null, { status: 204 }));
    await deleteSession(session, undefined, { fetch, baseUrl });
    expect(calls[0]?.url).toBe(`http://api/api/sessions/${session.sessionId}`);
    expect(calls[0]?.init.method).toBe('DELETE');
    expect(calls[0]?.init.headers).toEqual({ 'x-session-token': session.token });
    expect(calls[0]?.init.credentials).toBeUndefined();
  });

  it('un 404 cuenta como borrada', async () => {
    const { fetch } = mockFetch(
      jsonResponse({ code: 'SESSION_NOT_FOUND', message: 'x' }, { status: 404 }),
    );
    await expect(deleteSession(session, undefined, { fetch })).resolves.toBeUndefined();
  });

  it('otros fallos se propagan', async () => {
    const { fetch } = mockFetch(jsonResponse({ code: 'INTERNAL_ERROR' }, { status: 500 }));
    await expect(deleteSession(session, undefined, { fetch })).rejects.toMatchObject({
      status: 500,
    });
  });
});

describe('requestSummaryWithRetry', () => {
  const tooMany = () => jsonResponse({ code: 'TOO_MANY_REQUESTS', message: 'x' }, { status: 429 });

  function sequence(...responses: Response[]) {
    const calls: string[] = [];
    const fetch = ((url: string) => {
      calls.push(url);
      const next = responses.shift();
      return next ? Promise.resolve(next) : Promise.reject(new Error('sin respuesta'));
    }) as unknown as typeof globalThis.fetch;
    return { fetch, calls };
  }

  it('reintenta una vez tras 429 TOO_MANY_REQUESTS', async () => {
    const { fetch, calls } = sequence(tooMany(), jsonResponse(summary));
    await expect(
      requestSummaryWithRetry(session, undefined, { fetch, baseUrl }, 0),
    ).resolves.toEqual(summary);
    expect(calls).toHaveLength(2);
  });

  it('no reintenta más de una vez', async () => {
    const { fetch, calls } = sequence(tooMany(), tooMany(), jsonResponse(summary));
    await expect(
      requestSummaryWithRetry(session, undefined, { fetch, baseUrl }, 0),
    ).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(calls).toHaveLength(2);
  });

  it('no reintenta otros errores', async () => {
    const { fetch, calls } = sequence(
      jsonResponse({ code: 'SESSION_NOT_FOUND', message: 'x' }, { status: 404 }),
    );
    await expect(
      requestSummaryWithRetry(session, undefined, { fetch, baseUrl }, 0),
    ).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
    expect(calls).toHaveLength(1);
  });

  it('no reintenta si la señal se abortó durante la espera', async () => {
    const controller = new AbortController();
    const { fetch, calls } = sequence(tooMany(), jsonResponse(summary));
    const result = requestSummaryWithRetry(session, controller.signal, { fetch, baseUrl }, 50);
    controller.abort();
    await expect(result).rejects.toBeDefined();
    expect(calls).toHaveLength(1);
  });
});

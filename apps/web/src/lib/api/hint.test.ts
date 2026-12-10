import type { HintRequest } from '@speak/shared';
import { describe, expect, it } from 'vitest';
import { requestHint } from './hint';
import { jsonResponse, mockFetch } from './test-helpers';

const request: HintRequest = {
  scenario: 'restaurant',
  level: 'A2',
  history: [{ role: 'user', text: 'Hi' }],
  kind: 'how-to-say',
  query: 'quiero la cuenta',
};

describe('requestHint', () => {
  it('envia el cuerpo JSON y devuelve sugerencia y nota', async () => {
    const { fetch, calls } = mockFetch(
      jsonResponse({
        suggestion: 'Could I have the bill, please?',
        note: 'Más cortés que "I want".',
      }),
    );
    const result = await requestHint(request, undefined, { fetch, baseUrl: 'http://api' });
    expect(result).toEqual({
      suggestion: 'Could I have the bill, please?',
      note: 'Más cortés que "I want".',
    });
    expect(calls[0]?.url).toBe('http://api/api/hint');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(request);
  });

  it('la nota es opcional y se descarta si viene vacia', async () => {
    const { fetch } = mockFetch(jsonResponse({ suggestion: 'Sure.', note: '' }));
    expect(await requestHint(request, undefined, { fetch })).toEqual({ suggestion: 'Sure.' });
  });

  it('una respuesta que no cumple el esquema es invalida', async () => {
    const { fetch } = mockFetch(jsonResponse({ suggestion: '' }));
    await expect(requestHint(request, undefined, { fetch })).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('TOO_MANY_REQUESTS conserva Retry-After', async () => {
    const { fetch } = mockFetch(
      jsonResponse(
        { code: 'TOO_MANY_REQUESTS', message: 'x' },
        { status: 429, headers: { 'Retry-After': '9' } },
      ),
    );
    await expect(requestHint(request, undefined, { fetch })).rejects.toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      retryAfterSeconds: 9,
    });
  });
});

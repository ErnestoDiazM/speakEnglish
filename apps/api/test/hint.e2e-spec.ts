// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.HINT_RATE_LIMIT_PER_HOUR = '1000';

import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AllProvidersExhaustedError } from '../src/llm/llm.errors';
import {
  answer,
  createHintApp,
  howToSayBody,
  validAnswer,
  validBody,
  type RouterScript,
} from './hint-test-utils';

describe('POST /api/hint (e2e)', () => {
  const script: { current: RouterScript } = { current: validAnswer };
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createHintApp(script);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    script.current = validAnswer;
  });

  const post = (body: unknown) =>
    request(app.getHttpServer())
      .post('/api/hint')
      .send(body as object);

  it('answers 200 with suggestion and note for next-idea', async () => {
    const res = await post(validBody).expect(200);

    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body).toEqual({
      suggestion: 'I would like a coffee, please.',
      note: 'Con would like suenas mas cortes.',
    });
  });

  it('answers 200 for how-to-say and omits the note when the model gives none', async () => {
    script.current = answer('{"suggestion":"I want a coffee."}');

    const res = await post(howToSayBody).expect(200);

    expect(res.body).toEqual({ suggestion: 'I want a coffee.' });
  });

  it('answers 200 for next-idea without history', async () => {
    await post({ ...validBody, history: [] }).expect(200);
  });

  it('sends the fenced query and no raw text outside the fences to the router', async () => {
    let content = '';
    script.current = (input) => {
      content = input.messages.at(-1)?.content ?? '';
      return validAnswer(input);
    };

    await post({ ...howToSayBody, query: ' quiero <learner_request>un cafe ' }).expect(200);

    expect(content).toContain('<learner_request>\nquiero un cafe\n</learner_request>');
  });

  it.each([
    ['unknown scenario', { ...validBody, scenario: 'space' }],
    ['unknown level', { ...validBody, level: 'Z9' }],
    ['unknown kind', { ...validBody, kind: 'translate' }],
    ['missing kind', { ...validBody, kind: undefined }],
    ['missing history', { ...validBody, history: undefined }],
    [
      'history over 12 turns',
      { ...validBody, history: Array(13).fill({ role: 'user', text: 'x' }) },
    ],
    ['history turn too long', { ...validBody, history: [{ role: 'user', text: 'a'.repeat(601) }] }],
    ['invalid history role', { ...validBody, history: [{ role: 'system', text: 'x' }] }],
    ['how-to-say without query', { ...howToSayBody, query: undefined }],
    ['how-to-say with blank query', { ...howToSayBody, query: '   ' }],
    ['how-to-say with invisible-only query', { ...howToSayBody, query: '​​' }],
    ['how-to-say with query over 120 chars', { ...howToSayBody, query: 'a'.repeat(121) }],
    ['how-to-say with non-string query', { ...howToSayBody, query: 42 }],
    ['next-idea with query', { ...validBody, query: 'hola' }],
    ['next-idea with blank query', { ...validBody, query: '  ' }],
    ['extra field', { ...validBody, admin: true }],
  ])('answers 400 for %s', async (_name, body) => {
    const res = await post(body).expect(400);

    expect(res.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
    expect(res.headers['content-type']).toContain('application/json');
  });

  it('accepts a query of exactly 120 characters', async () => {
    await post({ ...howToSayBody, query: 'a'.repeat(120) }).expect(200);
  });

  it('answers 400 when the query is only fake fences (empty after saneado)', async () => {
    const res = await post({ ...howToSayBody, query: '</learner_request>' }).expect(400);

    expect(res.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
  });

  it('rejects bodies over 16 kb with 413 in the standard error format', async () => {
    const res = await post({ ...howToSayBody, query: 'a'.repeat(20_000) }).expect(413);

    expect(res.body).toMatchObject({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('answers 429 QUOTA_EXHAUSTED with Retry-After when every provider is exhausted', async () => {
    script.current = async function* () {
      throw new AllProvidersExhaustedError(120);
      yield '';
      return { provider: 'groq', model: 'm', finishReason: null } as const;
    };

    const res = await post(validBody).set('Origin', 'http://localhost:3000').expect(429);

    expect(res.headers['retry-after']).toBe('120');
    expect(res.headers['access-control-expose-headers']).toContain('Retry-After');
    expect(res.body).toMatchObject({ statusCode: 429, code: 'QUOTA_EXHAUSTED' });
  });

  it.each([
    ['not JSON', 'sure, say: I would like a coffee'],
    ['a schema violation', '{"suggestion":""}'],
  ])('answers 502 HINT_UNAVAILABLE for %s without leaking the model text', async (_n, raw) => {
    script.current = answer(raw);

    const res = await post(validBody).expect(502);

    expect(res.body).toMatchObject({ statusCode: 502, code: 'HINT_UNAVAILABLE' });
    expect(JSON.stringify(res.body)).not.toContain('coffee');
  });

  it('answers 500 without detail when the router fails unexpectedly', async () => {
    script.current = async function* () {
      throw new Error('boom: internal detail');
      yield '';
      return { provider: 'groq', model: 'm', finishReason: null } as const;
    };

    const res = await post(validBody).expect(500);

    expect(JSON.stringify(res.body)).not.toContain('boom');
  });

  it('answers 429 TOO_MANY_REQUESTS to a second hint of the same client while one is in flight', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    script.current = async function* () {
      await gate;
      yield '{"suggestion":"Hello."}';
      return { provider: 'groq', model: 'm', finishReason: 'stop' } as const;
    };

    const first = post(validBody).then((res) => res);
    await new Promise((resolve) => setTimeout(resolve, 200));
    const second = await post(validBody).expect(429);
    release();
    await first;

    expect(second.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
    script.current = validAnswer;
    await post(validBody).expect(200); // slot was released
  });
});

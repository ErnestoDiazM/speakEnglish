// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.CHAT_RATE_LIMIT_PER_HOUR = '1000';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { AllProvidersExhaustedError } from '../src/llm/llm.errors';
import type { CreateSessionResponse } from '@speak/shared';
import {
  chatAs,
  collectBody,
  createChatApp,
  eventNames,
  happyScript,
  startSession,
  type Script,
  validBody,
} from './chat-test-utils';

describe('POST /api/chat (e2e)', () => {
  const script: { current: Script } = { current: happyScript };
  let app: NestExpressApplication;
  let session: CreateSessionResponse;

  beforeAll(async () => {
    app = await createChatApp(script);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    script.current = happyScript;
    session = await startSession(app);
  });

  /** The session id and token are added: each case then tests only the field it changes. */
  const post = (body: unknown) => chatAs(app, session, body as object);

  it('streams delta, corrections and done as SSE with the proper headers', async () => {
    const res = await post(validBody).buffer(true).parse(collectBody).expect(200);

    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.headers['cache-control']).toBe('no-cache, no-transform');
    expect(res.headers['x-accel-buffering']).toBe('no');
    const body = res.body as unknown as string;
    expect(eventNames(body)).toEqual(['delta', 'delta', 'corrections', 'done']);
    expect(body).toContain('event: delta\ndata: {"text":"Nice, "}\n\n');
    expect(body).toContain('event: done\ndata: {}\n\n');
  });

  it.each([
    ['unknown scenario', { ...validBody, scenario: 'space' }],
    ['unknown level', { ...validBody, level: 'Z9' }],
    ['empty userText', { ...validBody, userText: '   ' }],
    ['too long userText', { ...validBody, userText: 'a'.repeat(501) }],
    [
      'history over 12 turns',
      { ...validBody, history: Array(13).fill({ role: 'user', text: 'x' }) },
    ],
    ['history turn too long', { ...validBody, history: [{ role: 'user', text: 'a'.repeat(601) }] }],
    ['invalid history role', { ...validBody, history: [{ role: 'system', text: 'x' }] }],
    ['whitespace-only history text', { ...validBody, history: [{ role: 'user', text: ' ​ ' }] }],
    ['extra field', { ...validBody, admin: true }],
  ])('answers 400 for %s', async (_name, body) => {
    const res = await post(body).expect(400);

    expect(res.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
    expect(res.headers['content-type']).toContain('application/json');
  });

  it('rejects bodies over 16 kb with 413 in the standard error format', async () => {
    const res = await post({ ...validBody, userText: 'a'.repeat(20_000) }).expect(413);

    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body).toMatchObject({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
    expect(res.body).toHaveProperty('message');
    expect(res.body).toHaveProperty('requestId');
  });

  it('answers a regular 429 QUOTA_EXHAUSTED with Retry-After when failing before the first event', async () => {
    script.current = async function* () {
      throw new AllProvidersExhaustedError(120);
      yield { type: 'done' } as const;
    };

    const res = await post(validBody).expect(429);

    expect(res.headers['retry-after']).toBe('120');
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body).toMatchObject({ statusCode: 429, code: 'QUOTA_EXHAUSTED' });
  });

  it('emits a generic error event when the stream fails midway', async () => {
    script.current = async function* () {
      yield { type: 'delta', text: 'Hello' };
      throw new Error('boom: internal detail');
    };

    const res = await post(validBody).buffer(true).parse(collectBody).expect(200);

    const body = res.body as unknown as string;
    expect(eventNames(body)).toEqual(['delta', 'error']);
    expect(body).toContain('"code":"INTERNAL_ERROR"');
    expect(body).not.toContain('boom');
  });

  it('emits QUOTA_EXHAUSTED as an error event when quota runs out midway', async () => {
    script.current = async function* () {
      yield { type: 'delta', text: 'Hello' };
      throw new AllProvidersExhaustedError(30);
    };

    const res = await post(validBody).buffer(true).parse(collectBody).expect(200);

    expect(res.body as unknown as string).toContain('"code":"QUOTA_EXHAUSTED"');
  });

  it('answers 429 TOO_MANY_REQUESTS to a second chat of the same client while one is in flight', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    script.current = async function* () {
      yield { type: 'delta', text: 'first' };
      await gate;
      yield { type: 'done' };
    };

    const first = post(validBody)
      .buffer(true)
      .parse(collectBody)
      .then((res) => res);
    await new Promise((resolve) => setTimeout(resolve, 200));
    const second = await post(validBody).expect(429);
    release();
    await first;

    expect(second.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
    await post(validBody).buffer(true).parse(collectBody).expect(200); // slot was released
  });
});

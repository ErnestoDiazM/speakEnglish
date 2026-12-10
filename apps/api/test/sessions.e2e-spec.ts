// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.CHAT_RATE_LIMIT_PER_HOUR = '1000';

import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SESSION_TOKEN_HEADER, type TutorStreamEvent } from '@speak/shared';
import request from 'supertest';
import { AllProvidersExhaustedError } from '../src/llm/llm.errors';
import { SessionRepository } from '../src/sessions/session.repository';
import { hashSessionToken } from '../src/sessions/session-token';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  chatAnonymous,
  chatAs,
  collectBody,
  eventNames,
  happyScript,
  startSession,
  type Script,
  validBody,
} from './chat-test-utils';
import { answer } from './hint-test-utils';
import { createSessionsApp, type FakeLlm, SUMMARY_JSON } from './sessions-test-utils';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const WEB_ORIGIN = 'http://localhost:3000';

describe('sessions API (e2e)', () => {
  const script: { current: Script } = { current: happyScript };
  const llm: FakeLlm = { current: answer(SUMMARY_JSON), calls: 0 };
  let app: NestExpressApplication;
  let repository: SessionRepository;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createSessionsApp(script, llm);
    repository = app.get(SessionRepository);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    script.current = happyScript;
    llm.current = answer(SUMMARY_JSON);
    llm.calls = 0;
  });

  const http = () => request(app.getHttpServer());
  const withToken = (token: string, req: request.Test) => req.set(SESSION_TOKEN_HEADER, token);
  const summaryOf = (id: string, token: string) =>
    withToken(token, http().post(`/api/sessions/${id}/summary`));
  const turnsOf = (id: string) => repository.listTurns(id);
  const fillTurns = async (id: string, count: number) => {
    for (let i = 0; i < count; i += 1) {
      await repository.appendTurn(id, { userText: `turn ${i}`, corrections: null });
    }
  };
  const withoutRequestId = (body: Record<string, unknown>) => ({ ...body, requestId: undefined });

  describe('POST /api/sessions', () => {
    it('creates a session: 201 with an id and a 256-bit token, storing only the hash', async () => {
      const res = await http().post('/api/sessions').send({ scenario: 'restaurant', level: 'B1' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        sessionId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      });
      const row = await prisma.session.findUniqueOrThrow({ where: { id: res.body.sessionId } });
      expect(row.tokenHash).toBe(hashSessionToken(res.body.token));
      expect(JSON.stringify(row)).not.toContain(res.body.token);
      expect(row).toMatchObject({ scenario: 'restaurant', level: 'B1', endedAt: null });
    });

    it.each([
      ['unknown scenario', { scenario: 'space', level: 'B1' }],
      ['unknown level', { scenario: 'restaurant', level: 'Z9' }],
      ['missing level', { scenario: 'restaurant' }],
      ['extra field', { scenario: 'restaurant', level: 'B1', admin: true }],
    ])('answers 400 for %s', async (_name, body) => {
      const res = await http().post('/api/sessions').send(body).expect(400);

      expect(res.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
    });
  });

  describe('POST /api/chat with a session', () => {
    it('stores the turn once the stream delivered its corrections', async () => {
      const session = await startSession(app);

      const res = await chatAs(app, session).buffer(true).parse(collectBody).expect(200);

      expect(eventNames(res.body as unknown as string)).toEqual([
        'delta',
        'delta',
        'corrections',
        'done',
      ]);
      const turns = await turnsOf(session.sessionId);
      expect(turns).toHaveLength(1);
      expect(turns[0]).toMatchObject({
        position: 1,
        userText: validBody.userText,
        corrections: { corrected: 'I went to the restaurant', isCorrect: false },
      });
    });

    it('stores a turn without adjustments when the model gave no corrections', async () => {
      script.current = async function* () {
        yield { type: 'delta', text: 'Hi' };
        yield { type: 'corrections', corrections: null };
        yield { type: 'done' };
      };
      const session = await startSession(app);

      await chatAs(app, session).buffer(true).parse(collectBody).expect(200);

      expect(await turnsOf(session.sessionId)).toEqual([
        { position: 1, userText: validBody.userText, corrections: null },
      ]);
    });

    it('does not store the turn when the stream fails before corrections', async () => {
      script.current = async function* () {
        yield { type: 'delta', text: 'Hello' };
        throw new Error('boom');
      };
      const session = await startSession(app);

      await chatAs(app, session).buffer(true).parse(collectBody).expect(200);

      expect(await turnsOf(session.sessionId)).toEqual([]);
    });

    it('does not store the turn when the client leaves before the corrections', async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (release = resolve));
      let innerClosed = false;
      script.current = async function* (): AsyncGenerator<TutorStreamEvent, void, void> {
        try {
          yield { type: 'delta', text: 'first' };
          await gate;
          yield { type: 'delta', text: 'second' };
          yield { type: 'corrections', corrections: null };
        } finally {
          innerClosed = true;
        }
      };
      const session = await startSession(app);
      await app.listen(0, '127.0.0.1');
      const { port } = app.getHttpServer().address() as AddressInfo;
      const abort = new AbortController();

      const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [SESSION_TOKEN_HEADER]: session.token },
        body: JSON.stringify({ sessionId: session.sessionId, ...validBody }),
        signal: abort.signal,
      });
      await response.body?.getReader().read();
      abort.abort();
      await new Promise((resolve) => setTimeout(resolve, 100));
      release();
      await new Promise((resolve) => setTimeout(resolve, 200));

      expect(innerClosed).toBe(true);
      expect(await turnsOf(session.sessionId)).toEqual([]);
    });

    it('answers 400 INVALID_SESSION_CREDENTIALS with only the id, only the token or a malformed token', async () => {
      const session = await startSession(app);
      const post = () => http().post('/api/chat').set(SESSION_TOKEN_HEADER, session.token);

      const onlyToken = await post().send(validBody).expect(400);
      const onlyId = await chatAnonymous(app, { sessionId: session.sessionId, ...validBody }).expect(
        400,
      );
      const badToken = await chatAs(app, { ...session, token: 'bad token!' }).expect(400);

      for (const res of [onlyToken, onlyId, badToken]) {
        expect(res.body).toMatchObject({ statusCode: 400, code: 'INVALID_SESSION_CREDENTIALS' });
      }
      expect(await turnsOf(session.sessionId)).toEqual([]);
    });

    it('answers 400 BAD_REQUEST for a sessionId that is not a UUID', async () => {
      const session = await startSession(app);

      const res = await chatAs(app, { ...session, sessionId: 'not-a-uuid' }).expect(400);

      expect(res.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
    });

    it('answers the same 404 for a wrong token and an unknown id (no existence oracle)', async () => {
      const session = await startSession(app);

      const wrongToken = await chatAs(app, { ...session, token: 'A'.repeat(43) }).expect(404);
      const unknownId = await chatAs(app, { ...session, sessionId: UNKNOWN_ID }).expect(404);

      expect(wrongToken.body).toMatchObject({ statusCode: 404, code: 'SESSION_NOT_FOUND' });
      expect(withoutRequestId(wrongToken.body)).toEqual(withoutRequestId(unknownId.body));
      expect(wrongToken.headers['content-type']).toContain('application/json');
    });

    it('answers 409 SESSION_FULL after 20 turns, before opening the stream', async () => {
      const session = await startSession(app);
      await fillTurns(session.sessionId, 20);

      const res = await chatAs(app, session).expect(409);

      expect(res.body).toMatchObject({ statusCode: 409, code: 'SESSION_FULL' });
      expect(res.headers['content-type']).toContain('application/json');
      expect(await turnsOf(session.sessionId)).toHaveLength(20);
    });

    it('answers 409 SESSION_CLOSED once the summary was requested', async () => {
      const session = await startSession(app);
      await fillTurns(session.sessionId, 1);
      await summaryOf(session.sessionId, session.token).expect(200);

      const res = await chatAs(app, session).expect(409);

      expect(res.body).toMatchObject({ statusCode: 409, code: 'SESSION_CLOSED' });
    });
  });

  describe('POST /api/chat without a session (storage is opt-in)', () => {
    it('answers the same stream and stores nothing', async () => {
      const appendTurn = jest.spyOn(repository, 'appendTurn');

      const res = await chatAnonymous(app).buffer(true).parse(collectBody).expect(200);

      expect(eventNames(res.body as unknown as string)).toEqual([
        'delta',
        'delta',
        'corrections',
        'done',
      ]);
      expect(appendTurn).not.toHaveBeenCalled();
      appendTurn.mockRestore();
    });
  });

  describe('POST /api/sessions/:id/summary', () => {
    const storeAdjustedTurns = async (id: string) => {
      await repository.appendTurn(id, {
        userText: 'I goed to the restaurant',
        corrections: {
          original: 'I goed to the restaurant',
          corrected: 'I went to the restaurant',
          changes: [{ from: 'goed', to: 'went', explanation: 'Pasado irregular.' }],
          isCorrect: false,
        },
      });
      await repository.appendTurn(id, { userText: 'Thanks', corrections: null });
    };

    it('returns the LLM summary with server-computed counts and closes the session', async () => {
      const session = await startSession(app);
      await storeAdjustedTurns(session.sessionId);

      const res = await summaryOf(session.sessionId, session.token).expect(200);

      expect(res.body).toMatchObject({
        source: 'llm',
        turns: 2,
        adjustedTurns: 1,
        suggestedLevel: 'B1',
      });
      expect(res.body.practicePhrases).toHaveLength(3);
      expect(llm.calls).toBe(1);
      const row = await prisma.session.findUniqueOrThrow({ where: { id: session.sessionId } });
      expect(row.endedAt).not.toBeNull();
      expect(row.summary).toMatchObject({ source: 'llm' });
    });

    it('serves the second summary from the cache without calling the LLM', async () => {
      const session = await startSession(app);
      await storeAdjustedTurns(session.sessionId);
      const first = await summaryOf(session.sessionId, session.token).expect(200);

      const second = await summaryOf(session.sessionId, session.token).expect(200);

      expect(second.body).toEqual(first.body);
      expect(llm.calls).toBe(1);
    });

    it('falls back to a local 200 summary when every provider is exhausted, and does not cache it', async () => {
      llm.current = () =>
        (async function* () {
          throw new AllProvidersExhaustedError(60);
          yield '';
        })();
      const session = await startSession(app);
      await storeAdjustedTurns(session.sessionId);

      const res = await summaryOf(session.sessionId, session.token).expect(200);

      expect(res.body).toMatchObject({ source: 'local', turns: 2, adjustedTurns: 1 });
      expect(res.body.practicePhrases).toEqual(['I went to the restaurant']);
      const row = await prisma.session.findUniqueOrThrow({ where: { id: session.sessionId } });
      expect(row.summary).toBeNull();
      expect(row.endedAt).not.toBeNull();
    });

    it('falls back to a local 200 summary when the model answers garbage', async () => {
      llm.current = answer('I am sorry, I cannot do that.');
      const session = await startSession(app);
      await storeAdjustedTurns(session.sessionId);

      const res = await summaryOf(session.sessionId, session.token).expect(200);

      expect(res.body).toMatchObject({ source: 'local' });
      expect(JSON.stringify(res.body)).not.toContain('cannot do that');
    });

    it('answers 429 TOO_MANY_REQUESTS to a second summary of the same client while one is in flight', async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (release = resolve));
      llm.current = () =>
        (async function* () {
          await gate;
          yield SUMMARY_JSON;
          return { provider: 'groq', model: 'm', finishReason: 'stop' } as const;
        })();
      const session = await startSession(app);
      await storeAdjustedTurns(session.sessionId);

      const first = summaryOf(session.sessionId, session.token).then((res) => res);
      await new Promise((resolve) => setTimeout(resolve, 300));
      const second = await summaryOf(session.sessionId, session.token).expect(429);
      release();
      const firstDone = await first;

      expect(second.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
      expect(firstDone.status).toBe(200);
      expect(firstDone.body).toMatchObject({ source: 'llm' });
      expect(llm.calls).toBe(1);
      await summaryOf(session.sessionId, session.token).expect(200); // slot was released
    });

    it('does not call the LLM when no turn had adjustments', async () => {
      const session = await startSession(app);
      await fillTurns(session.sessionId, 2);

      const res = await summaryOf(session.sessionId, session.token).expect(200);

      expect(res.body).toMatchObject({ source: 'local', turns: 2, adjustedTurns: 0 });
      expect(llm.calls).toBe(0);
    });

    it('answers 409 SESSION_EMPTY for a session without turns', async () => {
      const session = await startSession(app);

      const res = await summaryOf(session.sessionId, session.token).expect(409);

      expect(res.body).toMatchObject({ code: 'SESSION_EMPTY' });
    });

    it('answers the same 404 for a wrong token and an unknown id, and 400 for a bad id or token', async () => {
      const session = await startSession(app);

      const wrongToken = await summaryOf(session.sessionId, 'A'.repeat(43)).expect(404);
      const unknownId = await summaryOf(UNKNOWN_ID, session.token).expect(404);
      await summaryOf('not-a-uuid', session.token).expect(400);
      await http().post(`/api/sessions/${session.sessionId}/summary`).expect(400);

      expect(wrongToken.body).toMatchObject({ code: 'SESSION_NOT_FOUND' });
      expect(withoutRequestId(wrongToken.body)).toEqual(withoutRequestId(unknownId.body));
    });
  });

  describe('DELETE /api/sessions/:id', () => {
    it('answers 204, removes the session and its turns, then 404', async () => {
      const session = await startSession(app);
      await fillTurns(session.sessionId, 2);

      const first = await withToken(
        session.token,
        http().delete(`/api/sessions/${session.sessionId}`),
      );
      const second = await withToken(
        session.token,
        http().delete(`/api/sessions/${session.sessionId}`),
      );

      expect(first.status).toBe(204);
      expect(first.text).toBe('');
      expect(second.status).toBe(404);
      expect(second.body).toMatchObject({ code: 'SESSION_NOT_FOUND' });
      expect(await prisma.turn.count({ where: { sessionId: session.sessionId } })).toBe(0);
      await summaryOf(session.sessionId, session.token).expect(404);
    });

    it('does not delete with a wrong token (404, indistinguishable from an unknown id)', async () => {
      const session = await startSession(app);

      const wrongToken = await withToken(
        'A'.repeat(43),
        http().delete(`/api/sessions/${session.sessionId}`),
      ).expect(404);
      const unknownId = await withToken(
        session.token,
        http().delete(`/api/sessions/${UNKNOWN_ID}`),
      ).expect(404);

      expect(withoutRequestId(wrongToken.body)).toEqual(withoutRequestId(unknownId.body));
      expect(await prisma.session.count({ where: { id: session.sessionId } })).toBe(1);
    });
  });

  describe('CORS (cross-origin web app)', () => {
    const preflight = (headers: string) =>
      http()
        .options('/api/chat')
        .set('Origin', WEB_ORIGIN)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', headers);

    it('allows X-Session-Token and Content-Type in the preflight', async () => {
      const res = await preflight('content-type,x-session-token').expect(204);

      expect(res.headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
      const allowed = String(res.headers['access-control-allow-headers']).toLowerCase();
      expect(allowed.split(',').map((h) => h.trim())).toEqual(['content-type', 'x-session-token']);
    });

    it('does not echo headers outside the explicit list', async () => {
      const res = await preflight('content-type,x-evil').expect(204);

      expect(String(res.headers['access-control-allow-headers'])).not.toContain('x-evil');
    });

    it('answers the preflight of the session routes too', async () => {
      const res = await http()
        .options('/api/sessions/anything/summary')
        .set('Origin', WEB_ORIGIN)
        .set('Access-Control-Request-Method', 'DELETE')
        .set('Access-Control-Request-Headers', 'x-session-token')
        .expect(204);

      expect(String(res.headers['access-control-allow-headers'])).toContain('x-session-token');
    });

    it('keeps Retry-After readable by the web app on a cross-origin response', async () => {
      script.current = async function* () {
        throw new AllProvidersExhaustedError(120);
        yield { type: 'done' } as const;
      };
      const session = await startSession(app);

      const res = await chatAs(app, session).set('Origin', WEB_ORIGIN).expect(429);

      expect(res.headers['retry-after']).toBe('120');
      expect(res.headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
      expect(String(res.headers['access-control-expose-headers'])).toContain('Retry-After');
    });
  });
});

// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.SESSIONS_PER_CLIENT_PER_DAY = '2';
// No global summary budget: the LLM must never be reached.
process.env.SUMMARIES_PER_DAY = '0';
// A new secret per run gives this run fresh per-client counters in the shared dev database.
process.env.CLIENT_HASH_SECRET = `${Date.now()}-${Math.random()}-`.padEnd(40, 'x');

import type { NestExpressApplication } from '@nestjs/platform-express';
import { SESSION_TOKEN_HEADER } from '@speak/shared';
import request from 'supertest';
import { QUOTA_LIMITS } from '../src/quota/quota.service';
import { SessionRepository } from '../src/sessions/session.repository';
import { generateSessionToken, hashSessionToken } from '../src/sessions/session-token';
import { happyScript } from './chat-test-utils';
import { answer } from './hint-test-utils';
import { createSessionsApp, type FakeLlm, SUMMARY_JSON } from './sessions-test-utils';

describe('session limits (e2e)', () => {
  const llm: FakeLlm = { current: answer(SUMMARY_JSON), calls: 0 };
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createSessionsApp({ current: happyScript }, llm);
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 QUOTA_EXHAUSTED with Retry-After when the app session budget is spent, and gives the client unit back', async () => {
    const limits = app.get<Map<string, number>>(QUOTA_LIMITS);
    const appLimit = limits.get('app:*:SESSIONS');
    // A zero budget refuses without touching the shared counter other test files use in parallel.
    limits.set('app:*:SESSIONS', 0);
    try {
      // 3 refusals with a per-client budget of 2: all stay QUOTA_EXHAUSTED only if each one released.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const res = await request(app.getHttpServer())
          .post('/api/sessions')
          .send({ scenario: 'restaurant', level: 'B1' })
          .expect(429);

        expect(res.body).toMatchObject({ statusCode: 429, code: 'QUOTA_EXHAUSTED' });
        expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
      }
    } finally {
      limits.set('app:*:SESSIONS', appLimit ?? 0);
    }
  });

  it('answers 429 CLIENT_DAILY_LIMIT with Retry-After once the client created its sessions, and creates nothing', async () => {
    const create = () => request(app.getHttpServer()).post('/api/sessions');
    await create().send({ scenario: 'restaurant', level: 'B1' }).expect(201);
    await create().send({ scenario: 'small-talk', level: 'A2' }).expect(201);

    const res = await create().send({ scenario: 'restaurant', level: 'B1' }).expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'CLIENT_DAILY_LIMIT' });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(res.headers['content-type']).toContain('application/json');
  });

  it('answers a local summary without calling the LLM when the global summary budget is 0', async () => {
    const repository = app.get(SessionRepository);
    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    // Created through the repository: the client has no session allowance left.
    const id = await repository.create({ tokenHash, scenario: 'restaurant', level: 'B1' });
    await repository.appendTurn(id, {
      userText: 'I goed',
      corrections: {
        original: 'I goed',
        corrected: 'I went',
        changes: [{ from: 'goed', to: 'went', explanation: 'Pasado irregular.' }],
        isCorrect: false,
      },
    });

    const res = await request(app.getHttpServer())
      .post(`/api/sessions/${id}/summary`)
      .set(SESSION_TOKEN_HEADER, token)
      .expect(200);

    expect(res.body).toMatchObject({ source: 'local', turns: 1, adjustedTurns: 1 });
    expect(llm.calls).toBe(0);
    await repository.deleteAuthorized(id, tokenHash);
  });
});

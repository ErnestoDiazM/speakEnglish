// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.CHAT_RATE_LIMIT_PER_HOUR = '1000';
process.env.HINT_RATE_LIMIT_PER_HOUR = '1000';

import type { NestExpressApplication } from '@nestjs/platform-express';
import type { CreateSessionResponse } from '@speak/shared';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AllProvidersExhaustedError } from '../src/llm/llm.errors';
import { LlmRouterService } from '../src/llm/llm-router.service';
import type { ChatInput, RoutedChatStream } from '../src/llm/llm.types';
import { QuotaService } from '../src/quota/quota.service';
import { chatAnonymous, chatAs, collectBody, startSession } from './chat-test-utils';
import { validBody as hintBody, validAnswer } from './hint-test-utils';

const DAILY_LIMIT = 2;

/**
 * Real ConversationService, HintService and ClientTextQuotaService; only the LLM router and the
 * quota store are fakes. The fake store grants `DAILY_LIMIT` client REQUESTS per client hash.
 */
describe('per-client daily text cap (e2e)', () => {
  let app: NestExpressApplication;
  let session: CreateSessionResponse;
  let routerCalls: number;
  let routerFails: boolean;
  const reserved = new Map<string, number>();
  const settled: number[] = [];

  const chatRouter = (): RoutedChatStream => {
    routerCalls += 1;
    return (async function* () {
      if (routerFails) throw new AllProvidersExhaustedError(60);
      yield 'What would you like to eat?\n<<<CORRECTIONS>>>\n{"original":"a","corrected":"a","changes":[],"isCorrect":true}';
      return { provider: 'groq', model: 'fake', finishReason: 'stop' } as const;
    })();
  };
  const hintRouter = (input: ChatInput): RoutedChatStream => validAnswer(input);

  const quota = {
    reserve: jest.fn(async (provider: string, model: string, metric: string) => {
      if (metric === 'SESSIONS') {
        return { provider, model, metric, day: 'd', amount: 1 };
      }
      if (provider !== 'client' || metric !== 'REQUESTS') return null;
      const used = reserved.get(model) ?? 0;
      if (used >= DAILY_LIMIT) return null;
      reserved.set(model, used + 1);
      return { provider, model, metric, day: 'd', amount: 1 };
    }),
    settle: jest.fn(async (ticket: { model: string }, consumed: number) => {
      settled.push(consumed);
      if (consumed === 0) reserved.set(ticket.model, (reserved.get(ticket.model) ?? 1) - 1);
    }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(LlmRouterService)
      .useValue({
        chat: (input: ChatInput) => (input.maxTokens === 350 ? chatRouter() : hintRouter(input)),
      })
      .overrideProvider(QuotaService)
      .useValue(quota)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    session = await startSession(app);
    routerCalls = 0;
    routerFails = false;
    reserved.clear();
    settled.length = 0;
  });

  const chat = () => chatAs(app, session).buffer(true).parse(collectBody);
  const hint = () => request(app.getHttpServer()).post('/api/hint').send(hintBody);

  it('chat: answers 429 CLIENT_DAILY_LIMIT with Retry-After once the cap is spent, without calling the router', async () => {
    await chat().expect(200);
    await chat().expect(200);
    expect(routerCalls).toBe(2);

    const res = await chatAs(app, session).expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'CLIENT_DAILY_LIMIT' });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(routerCalls).toBe(2);
  });

  it('chat without a session: spends the same allowance as chat with a session', async () => {
    await chatAnonymous(app).buffer(true).parse(collectBody).expect(200);
    await chat().expect(200);
    expect(routerCalls).toBe(2);

    const res = await chatAnonymous(app).expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'CLIENT_DAILY_LIMIT' });
    expect(routerCalls).toBe(2);
  });

  it('hint: answers 429 CLIENT_DAILY_LIMIT with Retry-After once the cap is spent', async () => {
    await hint().expect(200);
    await hint().expect(200);

    const res = await hint().expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'CLIENT_DAILY_LIMIT' });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('shares one allowance between chat and hint', async () => {
    await chat().expect(200);
    await hint().expect(200);

    await hint().expect(429);
    await chatAs(app, session).expect(429);
  });

  it('does not charge a request that ended in all-providers-exhausted', async () => {
    routerFails = true;
    await chat().expect(429);
    await chat().expect(429);
    await chat().expect(429);

    expect(settled).toEqual([0, 0, 0]);
    expect(reserved.get([...reserved.keys()][0] ?? '')).toBe(0);
  });
});

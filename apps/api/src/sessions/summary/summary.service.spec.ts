import type { Corrections, SessionSummary } from '@speak/shared';
import { AllProvidersExhaustedError } from '../../llm/llm.errors';
import type { LlmRouterService } from '../../llm/llm-router.service';
import type { ChatInput, RoutedChatStream } from '../../llm/llm.types';
import type { ClientTextQuotaService } from '../../quota/client-text-quota.service';
import { QuotaStoreUnavailableError } from '../../quota/quota.errors';
import type { QuotaService } from '../../quota/quota.service';
import { sessionNotFound } from '../session.errors';
import type { SessionRepository } from '../session.repository';
import type { SessionRecord, TurnRecord } from '../session.types';
import { SUMMARY_MAX_OUTPUT_TOKENS, SUMMARY_TEMPERATURE } from '../sessions.constants';
import type { SessionsService } from '../sessions.service';
import { SummaryService } from './summary.service';

const SESSION_ID = '2f3f6c0e-3a6b-4a54-9f0e-6f2a3b1d4c5e';
const CLIENT = '203.0.113.7';
const CLIENT_TICKET = { provider: 'client', model: 'h', metric: 'REQUESTS', day: 'd', amount: 1 };
const APP_TICKET = { provider: 'app', model: '*', metric: 'SUMMARIES', day: 'd', amount: 1 };

const adjusted: Corrections = {
  original: 'I goed home',
  corrected: 'I went home',
  changes: [{ from: 'goed', to: 'went', explanation: 'Pasado irregular.' }],
  isCorrect: false,
};
const TURNS: TurnRecord[] = [
  { position: 1, userText: 'Hello', corrections: null },
  { position: 2, userText: 'I goed home', corrections: adjusted },
];

const LLM_OUTPUT = {
  achievements: ['Hablaste con claridad.'],
  recurringErrors: [],
  practicePhrases: ['I went home.', 'She ate dinner.', 'We saw a film.'],
  suggestedLevel: 'B1',
};

const record = (overrides: Partial<SessionRecord> = {}): SessionRecord => ({
  id: SESSION_ID,
  scenario: 'restaurant',
  level: 'B1',
  endedAt: null,
  summary: null,
  turnCount: 2,
  ...overrides,
});

interface Options {
  session?: SessionRecord;
  turns?: TurnRecord[];
  chunks?: string[];
  routerFailure?: Error;
  clientReserve?: () => Promise<unknown>;
  appReserve?: () => Promise<unknown>;
  saveFails?: boolean;
}

function build(options: Options = {}) {
  const calls: ChatInput[] = [];
  const router = {
    chat(input: ChatInput): RoutedChatStream {
      calls.push(input);
      return (async function* () {
        if (options.routerFailure) throw options.routerFailure;
        for (const chunk of options.chunks ?? [JSON.stringify(LLM_OUTPUT)]) yield chunk;
        return { provider: 'groq', model: 'm', finishReason: 'stop' } as const;
      })();
    },
  };
  const sessions = {
    authorize: jest.fn(async () => {
      if (!options.session && options.session !== undefined) throw sessionNotFound();
      return options.session ?? record();
    }),
    close: jest.fn(async () => undefined),
  };
  const repository = {
    listTurns: jest.fn(async () => options.turns ?? TURNS),
    saveSummary: jest.fn(async () => {
      if (options.saveFails) throw new Error('db down');
    }),
  };
  const clientQuota = {
    reserve: jest.fn(options.clientReserve ?? (async () => CLIENT_TICKET)),
    settle: jest.fn(async () => undefined),
    release: jest.fn(async () => undefined),
  };
  const quota = {
    reserve: jest.fn(options.appReserve ?? (async () => APP_TICKET)),
    settle: jest.fn(async () => undefined),
  };
  const service = new SummaryService(
    sessions as unknown as SessionsService,
    repository as unknown as SessionRepository,
    router as unknown as LlmRouterService,
    clientQuota as unknown as ClientTextQuotaService,
    quota as unknown as QuotaService,
  );
  return { service, calls, sessions, repository, clientQuota, quota };
}

const summarize = (service: SummaryService) => service.summarize(SESSION_ID, 'token', CLIENT);

describe('SummaryService', () => {
  describe('without calling the LLM', () => {
    it('returns the cached summary with no quota, no close and no model call', async () => {
      const cached: SessionSummary = {
        source: 'llm',
        turns: 2,
        adjustedTurns: 1,
        achievements: ['Bien.'],
        recurringErrors: [],
        practicePhrases: ['I went home.'],
        suggestedLevel: null,
      };
      const t = build({ session: record({ summary: cached }) });

      await expect(summarize(t.service)).resolves.toBe(cached);

      expect(t.calls).toHaveLength(0);
      expect(t.clientQuota.reserve).not.toHaveBeenCalled();
      expect(t.quota.reserve).not.toHaveBeenCalled();
      expect(t.sessions.close).not.toHaveBeenCalled();
    });

    it('propagates the 404 of a wrong token', async () => {
      const t = build({ session: null as unknown as SessionRecord });

      await expect(summarize(t.service)).rejects.toMatchObject({ status: 404 });
    });

    it('answers 409 SESSION_EMPTY for a session without turns and does not close it', async () => {
      const t = build({ session: record({ turnCount: 0 }) });

      await expect(summarize(t.service)).rejects.toMatchObject({
        status: 409,
        code: 'SESSION_EMPTY',
      });
      expect(t.sessions.close).not.toHaveBeenCalled();
    });

    it('returns the local summary when no turn has adjustments, spending no quota', async () => {
      const t = build({ turns: [{ position: 1, userText: 'Hello', corrections: null }] });

      const summary = await summarize(t.service);

      expect(summary).toMatchObject({ source: 'local', turns: 1, adjustedTurns: 0 });
      expect(t.sessions.close).toHaveBeenCalledWith(SESSION_ID);
      expect(t.calls).toHaveLength(0);
      expect(t.clientQuota.reserve).not.toHaveBeenCalled();
      expect(t.quota.reserve).not.toHaveBeenCalled();
      expect(t.repository.saveSummary).not.toHaveBeenCalled();
    });
  });

  describe('with the LLM', () => {
    it('closes the session, calls the model once and returns the validated summary with server counts', async () => {
      const t = build({
        chunks: [JSON.stringify(LLM_OUTPUT).slice(0, 40), JSON.stringify(LLM_OUTPUT).slice(40)],
      });

      const summary = await summarize(t.service);

      expect(summary).toEqual({ source: 'llm', turns: 2, adjustedTurns: 1, ...LLM_OUTPUT });
      expect(t.sessions.close).toHaveBeenCalledWith(SESSION_ID);
      expect(t.calls).toHaveLength(1);
      expect(t.calls[0]).toMatchObject({
        maxTokens: SUMMARY_MAX_OUTPUT_TOKENS,
        temperature: SUMMARY_TEMPERATURE,
      });
      expect(SUMMARY_MAX_OUTPUT_TOKENS).toBe(1200);
      expect(t.calls[0]?.messages.at(-1)?.content).toContain('<learner_message>');
    });

    it('does not trust turn counts the model returns', async () => {
      const t = build({
        chunks: [JSON.stringify({ ...LLM_OUTPUT, turns: 99, adjustedTurns: 99, source: 'local' })],
      });

      await expect(summarize(t.service)).resolves.toMatchObject({
        source: 'llm',
        turns: 2,
        adjustedTurns: 1,
      });
    });

    it('shares one computation between concurrent requests: one model call, one reservation', async () => {
      const t = build();

      const [first, second] = await Promise.all([summarize(t.service), summarize(t.service)]);

      expect(second).toBe(first);
      expect(t.calls).toHaveLength(1);
      expect(t.sessions.close).toHaveBeenCalledTimes(1);
      expect(t.clientQuota.reserve).toHaveBeenCalledTimes(1);
      expect(t.quota.reserve).toHaveBeenCalledTimes(1);
    });

    it('forgets the in-flight work once it settles, also after a failure, so a later call recomputes', async () => {
      const t = build({ turns: [{ position: 1, userText: 'Hello', corrections: null }] });
      t.repository.listTurns.mockRejectedValueOnce(new Error('db down'));

      await expect(summarize(t.service)).rejects.toThrow('db down');
      await expect(summarize(t.service)).resolves.toMatchObject({ source: 'local' });

      expect(t.sessions.close).toHaveBeenCalledTimes(2);
    });

    it('reserves 1 client allowance and 1 global summary, and settles both with 1', async () => {
      const t = build();

      await summarize(t.service);

      expect(t.clientQuota.reserve).toHaveBeenCalledWith(CLIENT);
      expect(t.quota.reserve).toHaveBeenCalledWith('app', '*', 'SUMMARIES', 1);
      expect(t.clientQuota.settle).toHaveBeenCalledWith(CLIENT_TICKET, undefined);
      expect(t.quota.settle).toHaveBeenCalledWith(APP_TICKET, 1);
    });

    it('caches only the llm summary', async () => {
      const t = build();

      const summary = await summarize(t.service);

      expect(t.repository.saveSummary).toHaveBeenCalledWith(SESSION_ID, summary);
    });

    it('still returns the summary when caching it fails', async () => {
      const t = build({ saveFails: true });

      await expect(summarize(t.service)).resolves.toMatchObject({ source: 'llm' });
    });
  });

  describe('falls back to a local 200 summary', () => {
    const expectLocal = async (t: ReturnType<typeof build>) => {
      const summary = await summarize(t.service);
      expect(summary).toMatchObject({ source: 'local', turns: 2, adjustedTurns: 1 });
      expect(summary.practicePhrases).toEqual(['I went home']);
      expect(t.repository.saveSummary).not.toHaveBeenCalled();
      expect(t.sessions.close).toHaveBeenCalled();
    };

    it('when the client allowance is spent, without calling the model or the global budget', async () => {
      const limit = Object.assign(new Error('limit'), { status: 429, code: 'CLIENT_DAILY_LIMIT' });
      const t = build({ clientReserve: async () => Promise.reject(limit) });

      await expectLocal(t);

      expect(t.calls).toHaveLength(0);
      expect(t.quota.reserve).not.toHaveBeenCalled();
      expect(t.clientQuota.release).not.toHaveBeenCalled();
    });

    it('when the global daily summary budget is spent, giving the client unit back', async () => {
      const t = build({ appReserve: async () => null });

      await expectLocal(t);

      expect(t.calls).toHaveLength(0);
      expect(t.clientQuota.release).toHaveBeenCalledWith(CLIENT_TICKET);
      expect(t.clientQuota.settle).not.toHaveBeenCalled();
    });

    it('when the quota store is down, giving the client unit back', async () => {
      const t = build({
        appReserve: async () => Promise.reject(new QuotaStoreUnavailableError()),
      });

      await expectLocal(t);

      expect(t.clientQuota.release).toHaveBeenCalledWith(CLIENT_TICKET);
    });

    it('when every provider is exhausted, charging nothing', async () => {
      const failure = new AllProvidersExhaustedError(60);
      const t = build({ routerFailure: failure });

      await expectLocal(t);

      expect(t.clientQuota.settle).toHaveBeenCalledWith(CLIENT_TICKET, failure);
      expect(t.quota.settle).toHaveBeenCalledWith(APP_TICKET, 0);
    });

    it('when the provider fails, charging the attempt', async () => {
      const failure = new Error('socket hang up');
      const t = build({ routerFailure: failure });

      await expectLocal(t);

      expect(t.clientQuota.settle).toHaveBeenCalledWith(CLIENT_TICKET, failure);
      expect(t.quota.settle).toHaveBeenCalledWith(APP_TICKET, 1);
    });

    it.each([
      ['not JSON', 'Here is your summary: great job!'],
      ['an empty answer', ''],
      ['JSON that breaks the schema', JSON.stringify({ ...LLM_OUTPUT, practicePhrases: ['one'] })],
    ])('when the model answers %s, charging the attempt and not retrying', async (_n, raw) => {
      const t = build({ chunks: [raw] });

      await expectLocal(t);

      expect(t.calls).toHaveLength(1);
      expect(t.clientQuota.settle).toHaveBeenCalledWith(CLIENT_TICKET, undefined);
      expect(t.quota.settle).toHaveBeenCalledWith(APP_TICKET, 1);
    });
  });

  it('never logs the learner text or the model text', async () => {
    const t = build({
      chunks: ['secret model words'],
      turns: [{ position: 1, userText: 'texto secreto del alumno', corrections: adjusted }],
    });
    const logged: string[] = [];
    const logger = (t.service as unknown as { logger: Record<string, (m: string) => void> }).logger;
    logger.warn = (m) => logged.push(m);
    logger.log = (m) => logged.push(m);

    await summarize(t.service);

    expect(logged.join(' ')).toContain('prompt=summary-v1');
    expect(logged.join(' ')).not.toMatch(/secret|secreto|goed/);
  });
});

import { Injectable, Logger } from '@nestjs/common';
import {
  summarizeCorrections,
  type SessionSummary,
  type SessionSummaryModelOutput,
} from '@speak/shared';
import { AllProvidersExhaustedError } from '../../llm/llm.errors';
import { LlmRouterService } from '../../llm/llm-router.service';
import type { ChatMessage, RoutedChatCompletion } from '../../llm/llm.types';
import { ClientTextQuotaService } from '../../quota/client-text-quota.service';
import { ANY_MODEL, APP_QUOTA_PROVIDER, type QuotaTicket } from '../../quota/quota.domain';
import { QuotaService } from '../../quota/quota.service';
import { sessionEmpty } from '../session.errors';
import { SessionRepository } from '../session.repository';
import type { SessionRecord, TurnRecord } from '../session.types';
import { SUMMARY_MAX_OUTPUT_TOKENS, SUMMARY_TEMPERATURE } from '../sessions.constants';
import { SessionsService } from '../sessions.service';
import { buildSummaryMessages } from './summary-message-builder';
import { parseSummaryOutput } from './summary-output.parser';
import { SUMMARY_PROMPT_VERSION } from './prompts/summary-v1';

/** Name, status and code only: provider messages could quote the prompt. */
function errorLabel(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown';
  const { status, code } = error as { status?: unknown; code?: unknown };
  return [
    error.name,
    typeof status === 'number' ? `status=${status}` : '',
    typeof code === 'string' ? `code=${code}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

interface Allowance {
  client: QuotaTicket;
  app: QuotaTicket;
}

/**
 * End-of-session summary. The local summary is always computed first; the LLM only enriches it
 * and any failure of it (no allowance, no quota, provider error, invalid JSON) falls back to the
 * local one with a normal 200, never a 5xx.
 */
@Injectable()
export class SummaryService {
  private readonly logger = new Logger(SummaryService.name);
  private readonly inFlight = new Map<string, Promise<SessionSummary>>();

  constructor(
    private readonly sessions: SessionsService,
    private readonly repository: SessionRepository,
    private readonly router: LlmRouterService,
    private readonly clientQuota: ClientTextQuotaService,
    private readonly quota: QuotaService,
  ) {}

  /**
   * 404 for a wrong id or token, 409 SESSION_EMPTY without turns. A cached LLM summary is returned
   * with no quota spent. Otherwise the session is closed, and only a successful LLM summary is cached.
   */
  async summarize(sessionId: string, token: string, clientKey: string): Promise<SessionSummary> {
    const session = await this.sessions.authorize(sessionId, token);
    if (session.summary) {
      return session.summary;
    }
    if (session.turnCount === 0) {
      throw sessionEmpty();
    }
    return this.shareInFlight(session, clientKey);
  }

  /**
   * Concurrent requests for the same session (already authorized) share ONE computation, so the LLM
   * and the quota are spent once. The entry is removed when the work settles, so a later call starts
   * fresh (and normally finds the cached summary).
   */
  private shareInFlight(session: SessionRecord, clientKey: string): Promise<SessionSummary> {
    const running = this.inFlight.get(session.id);
    if (running) {
      return running;
    }
    const work = this.compute(session, clientKey).finally(() => this.inFlight.delete(session.id));
    this.inFlight.set(session.id, work);
    return work;
  }

  private async compute(session: SessionRecord, clientKey: string): Promise<SessionSummary> {
    await this.sessions.close(session.id);
    const turns = await this.repository.listTurns(session.id);
    const local = summarizeCorrections(turns.map((turn) => turn.corrections));
    if (local.adjustedTurns === 0) {
      return local;
    }
    return (await this.enrich(session, turns, local, clientKey)) ?? local;
  }

  private async enrich(
    session: SessionRecord,
    turns: readonly TurnRecord[],
    local: SessionSummary,
    clientKey: string,
  ): Promise<SessionSummary | null> {
    const allowance = await this.reserveAllowance(clientKey);
    if (!allowance) {
      return null;
    }
    const messages = buildSummaryMessages({
      scenario: session.scenario,
      level: session.level,
      turns,
    });
    let failure: unknown;
    try {
      const output = await this.generate(messages);
      if (!output) {
        return null;
      }
      const summary: SessionSummary = {
        source: 'llm',
        turns: local.turns,
        adjustedTurns: local.adjustedTurns,
        ...output,
      };
      await this.cache(session.id, summary);
      return summary;
    } catch (error) {
      failure = error;
      this.logger.warn(`summary fell back to local: ${errorLabel(error)}`);
      return null;
    } finally {
      await this.settleAllowance(allowance, failure);
    }
  }

  /**
   * Reserves 1 of the client's text allowance and 1 of the app's daily summaries. Returns null (and
   * gives back what it took) when either is spent or the quota store fails.
   */
  private async reserveAllowance(clientKey: string): Promise<Allowance | null> {
    let client: QuotaTicket | undefined;
    try {
      client = await this.clientQuota.reserve(clientKey);
      const app = await this.quota.reserve(APP_QUOTA_PROVIDER, ANY_MODEL, 'SUMMARIES', 1);
      if (app) {
        return { client, app };
      }
      this.logger.warn('daily summary budget spent: using the local summary');
    } catch (error) {
      this.logger.warn(`summary allowance unavailable: ${errorLabel(error)}`);
    }
    if (client) {
      await this.clientQuota.release(client);
    }
    return null;
  }

  /** Like a chat turn: nothing is charged when no provider could answer at all. */
  private async settleAllowance({ client, app }: Allowance, failure: unknown): Promise<void> {
    await this.clientQuota.settle(client, failure);
    await this.quota.settle(app, failure instanceof AllProvidersExhaustedError ? 0 : 1);
  }

  private async generate(
    messages: readonly ChatMessage[],
  ): Promise<SessionSummaryModelOutput | null> {
    const startedAt = Date.now();
    const { text, completion } = await this.collect(messages);
    const output = parseSummaryOutput(text);
    const label =
      `prompt=${SUMMARY_PROMPT_VERSION} provider=${completion.provider} model=${completion.model} ` +
      `tokens=${completion.usage?.totalTokens ?? 'n/a'} finish=${completion.finishReason ?? 'n/a'} ` +
      `ms=${Date.now() - startedAt}`;
    if (output) {
      this.logger.log(`summary ok ${label}`);
    } else {
      this.logger.warn(`summary invalid output ${label}`);
    }
    return output;
  }

  private async collect(
    messages: readonly ChatMessage[],
  ): Promise<{ text: string; completion: RoutedChatCompletion }> {
    const stream = this.router.chat({
      messages,
      maxTokens: SUMMARY_MAX_OUTPUT_TOKENS,
      temperature: SUMMARY_TEMPERATURE,
    });
    let text = '';
    let step = await stream.next();
    while (!step.done) {
      text += step.value;
      step = await stream.next();
    }
    return { text, completion: step.value };
  }

  /** Best effort: a failed save still returns the summary just produced. */
  private async cache(sessionId: string, summary: SessionSummary): Promise<void> {
    try {
      await this.repository.saveSummary(sessionId, summary);
    } catch (error) {
      this.logger.warn(
        `could not cache the summary error=${error instanceof Error ? error.name : 'unknown'}`,
      );
    }
  }
}

import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { ANY_MODEL, APP_QUOTA_PROVIDER, secondsUntilQuotaReset } from '../quota/quota.domain';
import type { QuotaTicket } from '../quota/quota.domain';
import { QuotaService } from '../quota/quota.service';
import { ExhaustionRegistry, SHORT_WAIT_SECONDS } from './exhaustion-registry';
import type { ChainEntry } from './free-models';
import { quotaModelFor } from './llm-chain';
import { AllProvidersExhaustedError, ProviderRateLimitedError } from './llm.errors';
import type { LlmProviderName } from './llm-providers';
import type {
  ChatInput,
  ChatStream,
  LlmProvider,
  ProviderChatRequest,
  RoutedChatStream,
} from './llm.types';
import { estimateTokens } from './token-estimate';

export const LLM_CHAIN = Symbol('LLM_CHAIN');
export const LLM_PROVIDER_REGISTRY = Symbol('LLM_PROVIDER_REGISTRY');
export const LLM_MAX_TOKENS = Symbol('LLM_MAX_TOKENS');

interface Reservation {
  requests: QuotaTicket;
  tokens: QuotaTicket;
}

interface OpenedStream {
  stream: ChatStream;
  first: string;
}

/**
 * Walks the fallback chain. For each entry it reserves quota before calling, and moves on to the
 * next one on any failure that happens before the first token. Once a token was emitted the
 * provider is committed: a later failure is propagated, never retried elsewhere.
 */
@Injectable()
export class LlmRouterService {
  private readonly logger = new Logger(LlmRouterService.name);

  constructor(
    private readonly quota: QuotaService,
    private readonly exhaustion: ExhaustionRegistry,
    @Inject(LLM_CHAIN) private readonly chain: readonly ChainEntry[],
    @Inject(LLM_PROVIDER_REGISTRY)
    private readonly providers: ReadonlyMap<LlmProviderName, LlmProvider>,
    @Inject(LLM_MAX_TOKENS) private readonly maxTokensCap: number,
  ) {}

  /**
   * Streams text deltas; the return value says which provider answered and what it consumed.
   * Throws AllProvidersExhaustedError (before any delta) when nothing could serve the request, and
   * QuotaStoreUnavailableError when the quota store is down.
   */
  async *chat(input: ChatInput): RoutedChatStream {
    this.assertMessages(input);
    const maxTokens = this.normalizeMaxTokens(input.maxTokens);
    const estimate = estimateTokens(input.messages, maxTokens);

    const appTicket = await this.quota.reserve(APP_QUOTA_PROVIDER, ANY_MODEL, 'REQUESTS', 1);
    if (!appTicket) {
      this.logger.warn('Global daily app cap reached (or not configured)');
      throw new AllProvidersExhaustedError(secondsUntilQuotaReset(APP_QUOTA_PROVIDER));
    }

    let providerCalled = false;
    try {
      const waits: number[] = [];
      for (const entry of this.chain) {
        const provider = this.providers.get(entry.provider);
        const blocked = this.exhaustion.remainingSeconds(entry);
        if (!provider || blocked > 0) {
          waits.push(blocked || SHORT_WAIT_SECONDS);
          continue;
        }
        const reservation = await this.reserve(entry, estimate);
        if (!reservation) {
          waits.push(secondsUntilQuotaReset(entry.provider));
          continue;
        }
        providerCalled = true;
        const request: ProviderChatRequest = {
          model: entry.model,
          messages: input.messages,
          maxTokens,
          ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
          ...(entry.reasoningEffort ? { reasoningEffort: entry.reasoningEffort } : {}),
        };
        const opened = await this.open(provider, entry, request, reservation, estimate);
        if (typeof opened === 'number') {
          waits.push(opened);
          continue;
        }
        return yield* this.relay(entry, reservation, opened);
      }
      throw new AllProvidersExhaustedError(
        waits.length > 0 ? Math.max(1, Math.min(...waits)) : SHORT_WAIT_SECONDS,
      );
    } finally {
      await this.quota.settle(appTicket, providerCalled ? 1 : 0);
    }
  }

  /** Rejects before reserving anything: an empty conversation or a blank message is a client error. */
  private assertMessages({ messages }: ChatInput): void {
    if (messages.length === 0 || messages.some((message) => message.content.trim() === '')) {
      throw new BadRequestException('messages must not be empty');
    }
  }

  /** Integer in [1, cap]; a missing or non-finite request falls back to the cap. */
  private normalizeMaxTokens(requested: number | undefined): number {
    const wanted =
      requested !== undefined && Number.isFinite(requested) ? requested : this.maxTokensCap;
    return Math.max(1, Math.floor(Math.min(wanted, this.maxTokensCap)));
  }

  /** Reserves 1 request and the token estimate; releases everything if either is refused. */
  private async reserve(entry: ChainEntry, estimate: number): Promise<Reservation | null> {
    const model = quotaModelFor(entry);
    const requests = await this.quota.reserve(entry.provider, model, 'REQUESTS', 1);
    if (!requests) {
      return null;
    }
    try {
      const tokens = await this.quota.reserve(entry.provider, model, 'TOKENS', estimate);
      if (tokens) {
        return { requests, tokens };
      }
    } catch (error) {
      await this.quota.settle(requests, 0);
      throw error;
    }
    await this.quota.settle(requests, 0);
    return null;
  }

  /**
   * Starts the stream and waits for the first token. On failure settles the quota (the request
   * counts, the tokens are released), records the cause and returns the seconds to avoid this entry.
   */
  private async open(
    provider: LlmProvider,
    entry: ChainEntry,
    request: ProviderChatRequest,
    reservation: Reservation,
    estimate: number,
  ): Promise<OpenedStream | number> {
    const stream = provider.chat(request);
    try {
      const first = await stream.next();
      if (!first.done) {
        return { stream, first: first.value };
      }
      // Finished without a single token (e.g. all tokens spent on reasoning): unusable answer.
      await this.settle(reservation, first.value.usage?.totalTokens ?? estimate);
      this.logger.warn(`${entry.provider}/${entry.model} returned an empty answer, trying next`);
      return SHORT_WAIT_SECONDS;
    } catch (error) {
      await this.settle(reservation, 0);
      return this.recordFailure(entry, error);
    }
  }

  /** Forwards the stream after the first token and settles the quota exactly once at the end. */
  private async *relay(
    entry: ChainEntry,
    reservation: Reservation,
    { stream, first }: OpenedStream,
  ): RoutedChatStream {
    const startedAt = Date.now();
    let consumedTokens: number | undefined;
    try {
      yield first;
      for (;;) {
        const next = await stream.next();
        if (next.done) {
          consumedTokens = next.value.usage?.totalTokens;
          this.logger.log(
            `llm ok provider=${entry.provider} model=${entry.model} latencyMs=${Date.now() - startedAt} ` +
              `tokens=${consumedTokens ?? 'unknown'}`,
          );
          return { ...next.value, provider: entry.provider, model: entry.model };
        }
        yield next.value;
      }
    } catch (error) {
      this.recordFailure(entry, error);
      throw error;
    } finally {
      // Unknown usage (provider omitted it, stream broke or the consumer left): keep what was reserved.
      await this.settle(reservation, consumedTokens ?? reservation.tokens.amount);
      await stream.return({ finishReason: null });
    }
  }

  private async settle(reservation: Reservation, consumedTokens: number): Promise<void> {
    await this.quota.settle(reservation.requests, 1);
    await this.quota.settle(reservation.tokens, consumedTokens);
  }

  /** Logs the failure without any prompt content and returns the seconds to avoid the entry. */
  private recordFailure(entry: ChainEntry, error: unknown): number {
    const label = `provider=${entry.provider} model=${entry.model}`;
    if (error instanceof ProviderRateLimitedError) {
      this.exhaustion.markExhausted(entry, error.retryAfter);
      this.logger.warn(`llm 429 ${label} retryAfter=${error.retryAfter ?? 'none'}`);
      return this.exhaustion.remainingSeconds(entry) || SHORT_WAIT_SECONDS;
    }
    this.logger.warn(
      `llm failure ${label} error=${error instanceof Error ? error.name : 'unknown'}`,
    );
    return SHORT_WAIT_SECONDS;
  }
}

import type { TutorStreamEvent } from '@speak/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ClientTextQuotaService } from '../quota/client-text-quota.service';
import { LlmRouterService } from '../llm/llm-router.service';
import type { RoutedChatCompletion, RoutedChatStream } from '../llm/llm.types';
import { MAX_OUTPUT_TOKENS } from './conversation.constants';
import { normalizeHistory } from './history';
import { buildMessages, type ConversationInput } from './message-builder';
import { PROMPT_VERSION } from './prompts/system';
import { TutorResponseParser } from './tutor-response.parser';

/**
 * Stops the router stream so its `finally` settles the quota. Needed when this generator is
 * closed early (client left): the inner generator would otherwise stay suspended forever.
 */
async function closeStream(stream: RoutedChatStream): Promise<void> {
  await stream.return(undefined as unknown as RoutedChatCompletion);
}

/** One LLM call per turn: streamed tutor reply followed by validated corrections. */
@Injectable()
export class ConversationService {
  private readonly logger = new Logger(ConversationService.name);

  constructor(
    private readonly router: LlmRouterService,
    private readonly clientQuota: ClientTextQuotaService,
  ) {}

  /**
   * Errors (e.g. AllProvidersExhaustedError) propagate untouched; the caller maps them to the
   * transport format. Emits `delta`* then `corrections` then `done`. Reserves one unit of the
   * client's daily text allowance first (429 CLIENT_DAILY_LIMIT when spent) and settles it at the end.
   */
  async *reply(
    input: ConversationInput,
    clientKey: string,
  ): AsyncGenerator<TutorStreamEvent, void, void> {
    const startedAt = Date.now();
    const history = normalizeHistory(input.history);
    const messages = buildMessages({ ...input, history });
    const ticket = await this.clientQuota.reserve(clientKey);
    const stream = this.router.chat({ messages, maxTokens: MAX_OUTPUT_TOKENS });
    const parser = new TutorResponseParser();
    let failure: unknown;

    try {
      let step = await stream.next();
      while (!step.done) {
        const text = parser.push(step.value);
        if (text) yield { type: 'delta', text };
        step = await stream.next();
      }

      const { text, corrections } = parser.finish();
      if (text) yield { type: 'delta', text };
      yield { type: 'corrections', corrections };
      yield { type: 'done' };

      const { provider, model, usage, finishReason } = step.value;
      this.logger.log(
        `turn ok prompt=${PROMPT_VERSION} provider=${provider} model=${model} ` +
          `tokens=${usage?.totalTokens ?? 'n/a'} finish=${finishReason ?? 'n/a'} ` +
          `corrections=${corrections ? 'ok' : 'none'} ms=${Date.now() - startedAt}`,
      );
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      await closeStream(stream);
      await this.clientQuota.settle(ticket, failure);
    }
  }
}

import { BadRequestException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { CodedHttpException } from '../common/coded-http.exception';
import { ClientTextQuotaService } from '../quota/client-text-quota.service';
import { LlmRouterService } from '../llm/llm-router.service';
import type { ChatMessage, RoutedChatCompletion } from '../llm/llm.types';
import { buildHintMessages, sanitizeHintQuery } from './hint-message-builder';
import { parseHintOutput } from './hint-output.parser';
import { HINT_MAX_OUTPUT_TOKENS, HINT_TEMPERATURE } from './hint.constants';
import type { Hint, HintInput } from './hint.types';
import { HINT_PROMPT_VERSION } from './prompts/hint-v1';

export const HINT_UNAVAILABLE_CODE = 'HINT_UNAVAILABLE';
const HINT_UNAVAILABLE_MESSAGE = 'Could not produce a suggestion right now. Please try again.';

/** One non-streamed LLM call that returns a validated one-sentence suggestion. */
@Injectable()
export class HintService {
  private readonly logger = new Logger(HintService.name);

  constructor(
    private readonly router: LlmRouterService,
    private readonly clientQuota: ClientTextQuotaService,
  ) {}

  /**
   * Quota (app cap, provider reservation) and fallback are the router's. Provider errors such as
   * AllProvidersExhaustedError propagate untouched; an answer that is not valid JSON for the schema
   * is never retried and becomes 502 HINT_UNAVAILABLE without echoing the model text. One unit of
   * the client's daily text allowance is reserved before the router is called (429
   * CLIENT_DAILY_LIMIT when spent).
   */
  async suggest(input: HintInput, clientKey: string): Promise<Hint> {
    this.assertQueryUsable(input);
    const startedAt = Date.now();
    const { text, completion } = await this.collectWithAllowance(input, clientKey);
    const hint = parseHintOutput(text);
    if (!hint) {
      this.logger.warn(
        `hint invalid output prompt=${HINT_PROMPT_VERSION} kind=${input.kind} ` +
          `provider=${completion.provider} model=${completion.model} finish=${completion.finishReason ?? 'n/a'}`,
      );
      throw new CodedHttpException(
        HttpStatus.BAD_GATEWAY,
        HINT_UNAVAILABLE_CODE,
        HINT_UNAVAILABLE_MESSAGE,
      );
    }
    this.logger.log(
      `hint ok prompt=${HINT_PROMPT_VERSION} kind=${input.kind} provider=${completion.provider} ` +
        `model=${completion.model} tokens=${completion.usage?.totalTokens ?? 'n/a'} ms=${Date.now() - startedAt}`,
    );
    return hint;
  }

  /** A query that is only fake fences or invisible characters is empty after saneado. */
  private assertQueryUsable({ kind, query }: HintInput): void {
    if (kind === 'how-to-say' && sanitizeHintQuery(query ?? '') === '') {
      throw new BadRequestException('query must not be empty');
    }
  }

  private async collectWithAllowance(
    input: HintInput,
    clientKey: string,
  ): Promise<{ text: string; completion: RoutedChatCompletion }> {
    const messages = buildHintMessages(input);
    const ticket = await this.clientQuota.reserve(clientKey);
    let failure: unknown;
    try {
      return await this.collect(messages);
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      await this.clientQuota.settle(ticket, failure);
    }
  }

  private async collect(
    messages: readonly ChatMessage[],
  ): Promise<{ text: string; completion: RoutedChatCompletion }> {
    const stream = this.router.chat({
      messages,
      maxTokens: HINT_MAX_OUTPUT_TOKENS,
      temperature: HINT_TEMPERATURE,
    });
    let text = '';
    let step = await stream.next();
    while (!step.done) {
      text += step.value;
      step = await stream.next();
    }
    return { text, completion: step.value };
  }
}

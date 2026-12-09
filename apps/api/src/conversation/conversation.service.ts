import type { TutorStreamEvent } from '@speak/shared';
import { Injectable, Logger } from '@nestjs/common';
import { LlmRouterService } from '../llm/llm-router.service';
import type { RoutedChatCompletion, RoutedChatStream } from '../llm/llm.types';
import { MAX_OUTPUT_TOKENS } from './conversation.constants';
import { buildMessages, type ConversationInput } from './message-builder';
import { PROMPT_VERSION } from './prompts/system';
import { TutorResponseParser } from './tutor-response.parser';

type History = ConversationInput['history'];

/**
 * Roles must alternate user, tutor, user, tutor... and end in tutor (the new message is a user
 * turn). A leading tutor greeting and a trailing user turn are trimmed, since a normal UI produces
 * them; anything still out of order is a broken or tampered client history and is dropped.
 */
function normalizeHistory(history: History): History {
  const start = history.findIndex((turn) => turn.role === 'user');
  if (start === -1) {
    return [];
  }
  let trimmed = history.slice(start);
  if (trimmed.at(-1)?.role === 'user') {
    trimmed = trimmed.slice(0, -1);
  }
  const alternates = trimmed.every((turn, i) => turn.role === (i % 2 === 0 ? 'user' : 'tutor'));
  return alternates && trimmed.length % 2 === 0 ? trimmed : [];
}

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

  constructor(private readonly router: LlmRouterService) {}

  /**
   * Errors (e.g. AllProvidersExhaustedError) propagate untouched; the caller maps them to the
   * transport format. Emits `delta`* then `corrections` then `done`.
   */
  async *reply(input: ConversationInput): AsyncGenerator<TutorStreamEvent, void, void> {
    const startedAt = Date.now();
    const history = normalizeHistory(input.history);
    const stream = this.router.chat({
      messages: buildMessages({ ...input, history }),
      maxTokens: MAX_OUTPUT_TOKENS,
    });
    const parser = new TutorResponseParser();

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
    } finally {
      await closeStream(stream);
    }
  }
}

import OpenAI from 'openai';
import { ProviderRateLimitedError, ProviderUnavailableError } from './llm.errors';
import type { LlmProviderName } from './llm-providers';
import type {
  ChatCompletion,
  ChatStream,
  LlmProvider,
  LlmUsage,
  ProviderChatRequest,
} from './llm.types';

export interface OpenAiCompatibleOptions {
  name: LlmProviderName;
  baseURL: string;
  apiKey: string;
  timeoutMs: number;
}

/**
 * The only place that knows the OpenAI SDK. One instance per provider; Groq, Gemini and OpenRouter
 * all speak the same chat-completions dialect and differ only in baseURL and key.
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly name: LlmProviderName;
  private readonly client: OpenAI;
  private readonly timeoutMs: number;

  constructor({ name, baseURL, apiKey, timeoutMs }: OpenAiCompatibleOptions) {
    this.name = name;
    this.timeoutMs = timeoutMs;
    // Retries are the router's job (fallback to the next provider), not the SDK's.
    this.client = new OpenAI({ apiKey, baseURL, timeout: timeoutMs, maxRetries: 0 });
  }

  async *chat(request: ProviderChatRequest): ChatStream {
    try {
      return yield* this.stream(request);
    } catch (error) {
      throw this.toDomainError(error);
    }
  }

  private async *stream(request: ProviderChatRequest): ChatStream {
    const chunks = await this.client.chat.completions.create(
      {
        model: request.model,
        messages: request.messages.map(({ role, content }) => ({ role, content })),
        max_tokens: request.maxTokens,
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        stream: true,
        stream_options: { include_usage: true },
        ...(request.reasoningEffort ? { reasoning_effort: request.reasoningEffort } : {}),
      },
      // Bounds the whole call, including the stream body.
      { signal: AbortSignal.timeout(this.timeoutMs) },
    );

    let sawChoice = false;
    let finishReason: string | null = null;
    let usage: LlmUsage | undefined;
    for await (const chunk of chunks) {
      if ('error' in chunk) {
        throw new ProviderUnavailableError(this.name, 'error chunk in stream');
      }
      if (chunk.usage) {
        usage = {
          promptTokens: chunk.usage.prompt_tokens,
          completionTokens: chunk.usage.completion_tokens,
          totalTokens: chunk.usage.total_tokens,
        };
      }
      const choice = chunk.choices[0];
      if (!choice) {
        continue;
      }
      sawChoice = true;
      if (choice.delta.content) {
        yield choice.delta.content;
      }
      // OpenRouter reports mid-stream failures as finish_reason "error", outside the SDK types.
      if ((choice.finish_reason as string | null) === 'error') {
        throw new ProviderUnavailableError(this.name, 'finish_reason error');
      }
      finishReason = choice.finish_reason ?? finishReason;
    }
    if (!sawChoice) {
      throw new ProviderUnavailableError(this.name, 'response without choices');
    }
    const completion: ChatCompletion = { finishReason, ...(usage ? { usage } : {}) };
    return completion;
  }

  private toDomainError(error: unknown): Error {
    if (error instanceof ProviderRateLimitedError || error instanceof ProviderUnavailableError) {
      return error;
    }
    if (error instanceof OpenAI.APIError && error.status === 429) {
      return new ProviderRateLimitedError(this.name, parseRetryAfter(error.headers));
    }
    if (error instanceof OpenAI.APIError) {
      return new ProviderUnavailableError(this.name, `HTTP ${error.status ?? 'none'}`);
    }
    // Timeouts, aborts, DNS and socket failures. The message may echo request data: not forwarded.
    return new ProviderUnavailableError(this.name, error instanceof Error ? error.name : 'unknown');
  }
}

/** Retry-After as whole seconds, from either the delay or the HTTP-date form. */
export function parseRetryAfter(
  headers: Headers | undefined,
  now = Date.now(),
): number | undefined {
  const raw = headers?.get('retry-after');
  if (!raw) {
    return undefined;
  }
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) {
    return Math.max(0, Math.ceil(seconds));
  }
  const date = Date.parse(raw);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - now) / 1000));
}

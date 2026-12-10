import type { LlmProviderName } from './llm-providers';

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** What callers of the router provide. `maxTokens` is capped by LLM_MAX_TOKENS. */
export interface ChatInput {
  messages: readonly ChatMessage[];
  maxTokens?: number;
  /** Sampling temperature; omitted means the provider default. */
  temperature?: number;
}

/** What a single provider receives: model and limits are already resolved. */
export interface ProviderChatRequest {
  model: string;
  messages: readonly ChatMessage[];
  maxTokens: number;
  temperature?: number;
  /** Only sent for reasoning models (gpt-oss) to keep hidden reasoning tokens low. */
  reasoningEffort?: 'low';
}

export interface LlmUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/** Final result of a stream, returned by the generator once all deltas were emitted. */
export interface ChatCompletion {
  /** Absent when the provider did not report usage. */
  usage?: LlmUsage;
  finishReason: string | null;
}

/** Text deltas as they arrive; the generator's return value carries usage and finish reason. */
export type ChatStream = AsyncGenerator<string, ChatCompletion, void>;

export interface LlmProvider {
  readonly name: LlmProviderName;
  chat(request: ProviderChatRequest): ChatStream;
}

export interface RoutedChatCompletion extends ChatCompletion {
  provider: LlmProviderName;
  model: string;
}

export type RoutedChatStream = AsyncGenerator<string, RoutedChatCompletion, void>;

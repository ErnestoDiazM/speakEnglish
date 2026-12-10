import type { LlmProviderName } from './llm-providers';

/** One step of the fallback chain. */
export interface ChainEntry {
  provider: LlmProviderName;
  model: string;
  /** Reasoning models only: keeps hidden reasoning tokens (and quota use) low. */
  reasoningEffort?: 'low';
}

/**
 * Allow-list of models known to be free (no billing). A model outside this list never runs: the app
 * refuses to start. Review it whenever a provider changes its free tier.
 */
export const FREE_MODEL_ALLOWLIST: ReadonlySet<string> = new Set([
  'groq:openai/gpt-oss-20b',
  'groq:openai/gpt-oss-120b',
  'gemini:gemini-3.5-flash-lite',
  'openrouter:google/gemma-4-31b-it:free',
]);

/**
 * Allow-list of speech-to-text models known to be free. Separate from the chat one: they are served
 * by another endpoint and metered in audio seconds. The app refuses to start with anything else.
 */
export const STT_FREE_MODEL_ALLOWLIST: ReadonlySet<string> = new Set([
  'groq:whisper-large-v3-turbo',
]);

/** The single server-side transcription model (ADR 0003: Gemini cannot take webm/mp4 audio). */
export const SPEECH_TO_TEXT_ENTRY: ChainEntry = {
  provider: 'groq',
  model: 'whisper-large-v3-turbo',
};

/** Default fallback order (ADR 0003). LLM_PROVIDERS filters and reorders it by provider. */
export const DEFAULT_CHAIN: readonly ChainEntry[] = [
  { provider: 'groq', model: 'openai/gpt-oss-20b', reasoningEffort: 'low' },
  { provider: 'groq', model: 'openai/gpt-oss-120b', reasoningEffort: 'low' },
  { provider: 'gemini', model: 'gemini-3.5-flash-lite' },
  { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },
];

export function allowlistKey({ provider, model }: Pick<ChainEntry, 'provider' | 'model'>): string {
  return `${provider}:${model}`;
}

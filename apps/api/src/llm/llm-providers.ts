import {
  APP_QUOTA_PROVIDER,
  CLIENT_QUOTA_PROVIDER,
  type QuotaProvider,
} from '../quota/quota.domain';

/** Providers that can serve chat requests (everything with a quota except the app and client caps). */
export type LlmProviderName = Exclude<
  QuotaProvider,
  typeof APP_QUOTA_PROVIDER | typeof CLIENT_QUOTA_PROVIDER
>;

export const LLM_PROVIDER_NAMES: readonly LlmProviderName[] = ['groq', 'gemini', 'openrouter'];

/** OpenAI-compatible endpoints of the free tiers. */
export const LLM_BASE_URLS: Readonly<Record<LlmProviderName, string>> = {
  groq: 'https://api.groq.com/openai/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  openrouter: 'https://openrouter.ai/api/v1',
};

export function isLlmProviderName(value: string): value is LlmProviderName {
  return (LLM_PROVIDER_NAMES as readonly string[]).includes(value);
}

/** Parses LLM_PROVIDERS (`groq,gemini`): order is the fallback order. Throws if invalid. */
export function parseLlmProviders(raw: string): LlmProviderName[] {
  const names = raw
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
  if (names.length === 0) {
    throw new Error('LLM_PROVIDERS must list at least one provider');
  }
  const unknown = names.filter((name) => !isLlmProviderName(name));
  if (unknown.length > 0) {
    throw new Error(`LLM_PROVIDERS has unknown providers: ${unknown.join(', ')}`);
  }
  return [...new Set(names as LlmProviderName[])];
}

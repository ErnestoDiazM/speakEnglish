import type { LlmProviderName } from './llm-providers';

/** The provider answered 429. `retryAfter` is in seconds and absent if the header was missing. */
export class ProviderRateLimitedError extends Error {
  constructor(
    readonly provider: LlmProviderName,
    readonly retryAfter?: number,
  ) {
    super(`${provider} rate limited`);
    this.name = 'ProviderRateLimitedError';
  }
}

/** 5xx, timeout, network failure, other API errors or an unusable (empty/error) answer. */
export class ProviderUnavailableError extends Error {
  constructor(
    readonly provider: LlmProviderName,
    reason: string,
  ) {
    super(`${provider} unavailable: ${reason}`);
    this.name = 'ProviderUnavailableError';
  }
}

/** Every provider in the chain is out of quota or failing. `retryAfter` is in seconds. */
export class AllProvidersExhaustedError extends Error {
  constructor(readonly retryAfter: number) {
    super('All free LLM providers are exhausted or unavailable');
    this.name = 'AllProvidersExhaustedError';
  }
}

/**
 * The STT provider refused the file itself (HTTP 400/413/415/422): nothing was processed, so no
 * audio was consumed. Not a quota or availability problem.
 */
export class ProviderRejectedInputError extends Error {
  constructor(
    readonly provider: LlmProviderName,
    readonly status: number,
  ) {
    super(`${provider} rejected the input (HTTP ${status})`);
    this.name = 'ProviderRejectedInputError';
  }
}

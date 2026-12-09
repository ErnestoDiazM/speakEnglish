import { type QuotaLimits, quotaLimitKey } from '../quota/quota-limits';
import { ANY_MODEL } from '../quota/quota.domain';
import { allowlistKey, type ChainEntry, DEFAULT_CHAIN, FREE_MODEL_ALLOWLIST } from './free-models';
import type { LlmProviderName } from './llm-providers';

const OPENROUTER_FREE_SUFFIX = ':free';

/** Model name under which the quota of this entry is kept (OpenRouter limits the whole account). */
export function quotaModelFor({ provider, model }: ChainEntry): string {
  return provider === 'openrouter' ? ANY_MODEL : model;
}

/**
 * Startup guard: every model must be allow-listed, OpenRouter models must end in `:free` and both
 * REQUESTS and TOKENS budgets must exist. Any problem prevents the app from starting.
 */
export function validateChain(chain: readonly ChainEntry[], limits: QuotaLimits): void {
  const problems: string[] = [];
  for (const entry of chain) {
    const label = allowlistKey(entry);
    if (!FREE_MODEL_ALLOWLIST.has(label)) {
      problems.push(`${label} is not in the free-model allow-list`);
    }
    if (entry.provider === 'openrouter' && !entry.model.endsWith(OPENROUTER_FREE_SUFFIX)) {
      problems.push(`${label} is an OpenRouter model without the ${OPENROUTER_FREE_SUFFIX} suffix`);
    }
    for (const metric of ['REQUESTS', 'TOKENS'] as const) {
      const key = quotaLimitKey({ provider: entry.provider, model: quotaModelFor(entry), metric });
      if (!limits.has(key)) {
        problems.push(`${label} has no quota budget (${key})`);
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(`Invalid LLM chain:\n- ${problems.join('\n- ')}`);
  }
}

export interface ResolveChainOptions {
  limits: QuotaLimits;
  /** From LLM_PROVIDERS: providers allowed and their order. */
  providerOrder: readonly LlmProviderName[];
  /** Providers that have an API key. */
  enabled: ReadonlySet<LlmProviderName>;
  /** True in production: starting without any usable provider is an error. */
  requireProvider: boolean;
  chain?: readonly ChainEntry[];
}

/** Validates the full chain, then keeps the enabled providers in LLM_PROVIDERS order. */
export function resolveChain(options: ResolveChainOptions): ChainEntry[] {
  const { limits, providerOrder, enabled, requireProvider, chain = DEFAULT_CHAIN } = options;
  validateChain(chain, limits);
  const resolved = providerOrder
    .filter((provider) => enabled.has(provider))
    .flatMap((provider) => chain.filter((entry) => entry.provider === provider));
  if (resolved.length === 0 && requireProvider) {
    throw new Error('No LLM provider is enabled: set at least one API key listed in LLM_PROVIDERS');
  }
  return resolved;
}

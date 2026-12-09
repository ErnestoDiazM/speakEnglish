import { Injectable, Logger } from '@nestjs/common';
import type { ChainEntry } from './free-models';
import { LLM_BASE_URLS } from './llm-providers';

interface OpenRouterModel {
  id: string;
  pricing?: Record<string, unknown>;
}

/** Fields that bill per use; all must be exactly zero for a model to count as free. */
const BILLED_FIELDS = ['prompt', 'completion'] as const;

/**
 * Confirms with OpenRouter's public catalog that its chain models cost 0/0. Fail closed: a model
 * that is missing, priced or not verifiable (catalog unreachable) is dropped from the chain.
 */
@Injectable()
export class FreeModelVerifier {
  private readonly logger = new Logger(FreeModelVerifier.name);

  async retainVerifiedFree(chain: readonly ChainEntry[], timeoutMs: number): Promise<ChainEntry[]> {
    if (!chain.some((entry) => entry.provider === 'openrouter')) {
      return [...chain];
    }
    const free = await this.fetchFreeModelIds(timeoutMs);
    return chain.filter((entry) => {
      if (entry.provider !== 'openrouter' || free?.has(entry.model)) {
        return true;
      }
      this.logger.warn(`Excluding openrouter:${entry.model}: not verified as free (0/0 pricing)`);
      return false;
    });
  }

  private async fetchFreeModelIds(timeoutMs: number): Promise<Set<string> | undefined> {
    try {
      const response = await fetch(`${LLM_BASE_URLS.openrouter}/models`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const body = (await response.json()) as { data?: OpenRouterModel[] };
      return new Set((body.data ?? []).filter(isZeroPriced).map((model) => model.id));
    } catch (error) {
      this.logger.warn(`Could not read the OpenRouter model catalog: ${String(error)}`);
      return undefined;
    }
  }
}

/** Free only if prompt and completion are present and EVERY pricing field present is zero. */
function isZeroPriced(model: OpenRouterModel): boolean {
  const pricing = model.pricing;
  if (typeof pricing !== 'object' || pricing === null) {
    return false;
  }
  const hasBilledFields = BILLED_FIELDS.every((field) => field in pricing);
  return hasBilledFields && Object.values(pricing).every(isZeroPrice);
}

function isZeroPrice(price: unknown): boolean {
  if (typeof price === 'number') {
    return price === 0;
  }
  return typeof price === 'string' && /^0+(\.0+)?$/.test(price.trim());
}

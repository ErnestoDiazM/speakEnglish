import { type QuotaLimits, quotaLimitKey } from '../quota/quota-limits';
import { allowlistKey, type ChainEntry, STT_FREE_MODEL_ALLOWLIST } from '../llm/free-models';
import { quotaModelFor } from '../llm/llm-chain';

/**
 * Startup guard for the speech-to-text model: it must be allow-listed as free and have both
 * REQUESTS and AUDIO_SECONDS budgets. Any problem prevents the app from starting.
 */
export function validateSpeechModel(entry: ChainEntry, limits: QuotaLimits): void {
  const label = allowlistKey(entry);
  const problems: string[] = [];
  if (!STT_FREE_MODEL_ALLOWLIST.has(label)) {
    problems.push(`${label} is not in the free speech-to-text allow-list`);
  }
  for (const metric of ['REQUESTS', 'AUDIO_SECONDS'] as const) {
    const key = quotaLimitKey({ provider: entry.provider, model: quotaModelFor(entry), metric });
    if (!limits.has(key)) {
      problems.push(`${label} has no quota budget (${key})`);
    }
  }
  if (problems.length > 0) {
    throw new Error(`Invalid speech-to-text model:\n- ${problems.join('\n- ')}`);
  }
}

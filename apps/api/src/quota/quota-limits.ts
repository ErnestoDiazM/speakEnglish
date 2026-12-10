import {
  ANY_MODEL,
  APP_QUOTA_PROVIDER,
  CLIENT_QUOTA_PROVIDER,
  isQuotaMetric,
  isQuotaProvider,
  type QuotaKey,
} from './quota.domain';

/** Budget per day, keyed by `provider:model:metric` (see {@link quotaLimitKey}). */
export type QuotaLimits = ReadonlyMap<string, number>;

export function quotaLimitKey({ provider, model, metric }: QuotaKey): string {
  return `${provider}:${model}:${metric}`;
}

/** Largest accepted budget: keeps sums well inside PostgreSQL's int range (the `::int` cast). */
export const MAX_QUOTA_VALUE = 2_000_000_000;

const APP_REQUESTS_KEY = quotaLimitKey({
  provider: APP_QUOTA_PROVIDER,
  model: ANY_MODEL,
  metric: 'REQUESTS',
});

const CLIENT_AUDIO_SECONDS_KEY = quotaLimitKey({
  provider: CLIENT_QUOTA_PROVIDER,
  model: ANY_MODEL,
  metric: 'AUDIO_SECONDS',
});

const CLIENT_TEXT_REQUESTS_KEY = quotaLimitKey({
  provider: CLIENT_QUOTA_PROVIDER,
  model: ANY_MODEL,
  metric: 'REQUESTS',
});

const CLIENT_SESSIONS_KEY = quotaLimitKey({
  provider: CLIENT_QUOTA_PROVIDER,
  model: ANY_MODEL,
  metric: 'SESSIONS',
});

const APP_SUMMARIES_KEY = quotaLimitKey({
  provider: APP_QUOTA_PROVIDER,
  model: ANY_MODEL,
  metric: 'SUMMARIES',
});

const APP_SESSIONS_KEY = quotaLimitKey({
  provider: APP_QUOTA_PROVIDER,
  model: ANY_MODEL,
  metric: 'SESSIONS',
});

/**
 * Budget of a quota key. The `client` provider has one wildcard budget (`client:*:metric`) shared
 * by every client hash; any other key must match exactly.
 */
export function findQuotaLimit(limits: QuotaLimits, key: QuotaKey): number | undefined {
  const lookup = key.provider === CLIENT_QUOTA_PROVIDER ? { ...key, model: ANY_MODEL } : key;
  return limits.get(quotaLimitKey(lookup));
}

/**
 * Default daily budgets at about 80 % of the free tier. CEILING VALUES NOT CONFIRMED: review them at
 * console.groq.com/settings/limits and aistudio.google.com/rate-limit before relying on them.
 * A key that is missing here (and not overridden) has no budget: the call is never made.
 *
 * IMPORTANT: GEMINI_API_KEY must belong to a Google AI Studio project WITHOUT billing enabled. With
 * billing, Google charges beyond the free tier instead of answering 429, and these budgets are only
 * our own guard, not a hard stop.
 */
export const DEFAULT_QUOTA_LIMITS: Readonly<Record<string, number>> = {
  'groq:openai/gpt-oss-20b:REQUESTS': 800,
  'groq:openai/gpt-oss-20b:TOKENS': 160_000,
  'groq:openai/gpt-oss-120b:REQUESTS': 800,
  'groq:openai/gpt-oss-120b:TOKENS': 160_000,
  'groq:whisper-large-v3-turbo:REQUESTS': 1_600,
  'groq:whisper-large-v3-turbo:AUDIO_SECONDS': 23_040,
  'gemini:gemini-3.5-flash-lite:REQUESTS': 100,
  // Providers without a published daily token limit: own guard (about 4k tokens per request).
  'gemini:gemini-3.5-flash-lite:TOKENS': 400_000,
  'openrouter:*:REQUESTS': 40,
  'openrouter:*:TOKENS': 160_000,
};

/** Splits on the first and last colon: model names such as `x/y:free` may contain colons. */
function isValidLimitKey(key: string): boolean {
  const first = key.indexOf(':');
  const last = key.lastIndexOf(':');
  if (first <= 0 || last <= first + 1 || last === key.length - 1) {
    return false;
  }
  return isQuotaProvider(key.slice(0, first)) && isQuotaMetric(key.slice(last + 1));
}

function assertLowersDefault(key: string, value: number): void {
  if (key === APP_REQUESTS_KEY) {
    throw new Error(`QUOTA_OVERRIDES cannot set "${key}": use APP_REQUESTS_PER_DAY`);
  }
  if (key === APP_SUMMARIES_KEY) {
    throw new Error(`QUOTA_OVERRIDES cannot set "${key}": use SUMMARIES_PER_DAY`);
  }
  if (key === APP_SESSIONS_KEY) {
    throw new Error(`QUOTA_OVERRIDES cannot set "${key}": use SESSIONS_PER_DAY`);
  }
  if (key.startsWith(`${CLIENT_QUOTA_PROVIDER}:`)) {
    throw new Error(
      `QUOTA_OVERRIDES cannot set "${key}": use TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY, CLIENT_TEXT_REQUESTS_PER_DAY or SESSIONS_PER_CLIENT_PER_DAY`,
    );
  }
  const defaultValue = DEFAULT_QUOTA_LIMITS[key];
  if (defaultValue === undefined) {
    throw new Error(`QUOTA_OVERRIDES key "${key}" is not a known limit`);
  }
  if (value > defaultValue) {
    throw new Error(
      `QUOTA_OVERRIDES value for "${key}" exceeds its default: overrides can only lower`,
    );
  }
}

/**
 * Parses the QUOTA_OVERRIDES JSON: `{"provider:model:metric": integer >= 0}`. Throws if invalid.
 * Overrides can only LOWER a default: unknown keys, values above the default and the global app cap
 * (`app:*:REQUESTS`, which only comes from APP_REQUESTS_PER_DAY) are rejected. Messages never echo values.
 */
export function parseQuotaOverrides(raw: string): Record<string, number> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('QUOTA_OVERRIDES must be valid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('QUOTA_OVERRIDES must be a JSON object');
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (!isValidLimitKey(key)) {
      throw new Error(`QUOTA_OVERRIDES key "${key}" must look like provider:model:metric`);
    }
    if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > MAX_QUOTA_VALUE) {
      throw new Error(
        `QUOTA_OVERRIDES value for "${key}" must be an integer between 0 and ${MAX_QUOTA_VALUE}`,
      );
    }
    assertLowersDefault(key, value as number);
  }
  return parsed as Record<string, number>;
}

/** Keys that QUOTA_OVERRIDES lowers (empty if unset); used to warn at boot. */
export function overriddenQuotaKeys(overridesJson: string | undefined): string[] {
  return overridesJson === undefined ? [] : Object.keys(parseQuotaOverrides(overridesJson));
}

/** Caps of the session feature (ADR 0005); like the other caps they never come from QUOTA_OVERRIDES. */
export interface SessionQuotaCaps {
  /** Sessions one client may create per day. */
  clientSessionsPerDay?: number;
  /** Sessions the whole app may create per day. */
  appSessionsPerDay?: number;
  /** LLM summaries the whole app may produce per day. */
  appSummariesPerDay?: number;
}

/**
 * Defaults, then QUOTA_OVERRIDES (lower only), plus the global app cap from `appRequestsPerDay`,
 * the per-client audio and text caps and the session caps. Without them those caps have no
 * budget and the calls they guard are refused (fail closed).
 */
export function resolveQuotaLimits(
  overridesJson: string | undefined,
  appRequestsPerDay?: number,
  clientAudioSecondsPerDay?: number,
  clientTextRequestsPerDay?: number,
  sessionCaps: SessionQuotaCaps = {},
): QuotaLimits {
  const overrides = overridesJson === undefined ? {} : parseQuotaOverrides(overridesJson);
  const appCap = appRequestsPerDay === undefined ? {} : { [APP_REQUESTS_KEY]: appRequestsPerDay };
  const clientCap =
    clientAudioSecondsPerDay === undefined
      ? {}
      : { [CLIENT_AUDIO_SECONDS_KEY]: clientAudioSecondsPerDay };
  const clientTextCap =
    clientTextRequestsPerDay === undefined
      ? {}
      : { [CLIENT_TEXT_REQUESTS_KEY]: clientTextRequestsPerDay };
  const { clientSessionsPerDay, appSessionsPerDay, appSummariesPerDay } = sessionCaps;
  const sessionsCap =
    clientSessionsPerDay === undefined ? {} : { [CLIENT_SESSIONS_KEY]: clientSessionsPerDay };
  const appSessionsCap =
    appSessionsPerDay === undefined ? {} : { [APP_SESSIONS_KEY]: appSessionsPerDay };
  const summariesCap =
    appSummariesPerDay === undefined ? {} : { [APP_SUMMARIES_KEY]: appSummariesPerDay };
  return new Map(
    Object.entries({
      ...DEFAULT_QUOTA_LIMITS,
      ...overrides,
      ...appCap,
      ...clientCap,
      ...clientTextCap,
      ...sessionsCap,
      ...appSessionsCap,
      ...summariesCap,
    }),
  );
}

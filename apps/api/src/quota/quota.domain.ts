/** Pseudo provider that holds the global daily cap of the whole app (APP_REQUESTS_PER_DAY). */
export const APP_QUOTA_PROVIDER = 'app';

/**
 * Pseudo provider for the per-client daily cap. Its `model` is a hash of the client (never the IP);
 * the limit is a wildcard (see findQuotaLimit).
 */
export const CLIENT_QUOTA_PROVIDER = 'client';

export const QUOTA_PROVIDERS = [
  'groq',
  'gemini',
  'openrouter',
  APP_QUOTA_PROVIDER,
  CLIENT_QUOTA_PROVIDER,
] as const;
export type QuotaProvider = (typeof QUOTA_PROVIDERS)[number];

/**
 * SESSIONS: sessions a client may create per day (provider `client`). SUMMARIES: LLM summaries the
 * whole app may make per day (provider `app`).
 */
export const QUOTA_METRICS = [
  'REQUESTS',
  'TOKENS',
  'AUDIO_SECONDS',
  'SESSIONS',
  'SUMMARIES',
] as const;
export type QuotaMetric = (typeof QUOTA_METRICS)[number];

/**
 * Model name used when a provider limits the whole account instead of each model
 * (OpenRouter free tier). Quota keys for such providers always use this value.
 */
export const ANY_MODEL = '*';

/** Time zone in which each provider's daily quota resets. */
export const PROVIDER_RESET_TIME_ZONES: Readonly<Record<QuotaProvider, string>> = {
  // Not documented by Groq: UTC is the conservative assumption.
  groq: 'UTC',
  gemini: 'America/Los_Angeles',
  openrouter: 'UTC',
  app: 'UTC',
  client: 'UTC',
};

const SECONDS_PER_DAY = 86_400;

/**
 * Seconds left until the provider's quota day rolls over. Uses the wall clock of the reset zone, so
 * it can be off by up to one hour on the two daylight-saving days per year.
 */
export function secondsUntilQuotaReset(provider: QuotaProvider, now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: PROVIDER_RESET_TIME_ZONES[provider],
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(now);
  const part = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  return SECONDS_PER_DAY - (part('hour') * 3600 + part('minute') * 60 + part('second'));
}

/** Calendar day (YYYY-MM-DD) in the provider's reset time zone. */
export type QuotaDay = string;

export interface QuotaKey {
  provider: QuotaProvider;
  model: string;
  metric: QuotaMetric;
}

/** Proof of a successful reservation; needed to settle it afterwards. */
export interface QuotaTicket extends QuotaKey {
  day: QuotaDay;
  amount: number;
}

export interface QuotaUsageSnapshot {
  reserved: number;
  consumed: number;
}

export function isQuotaProvider(value: string): value is QuotaProvider {
  return (QUOTA_PROVIDERS as readonly string[]).includes(value);
}

export function isQuotaMetric(value: string): value is QuotaMetric {
  return (QUOTA_METRICS as readonly string[]).includes(value);
}

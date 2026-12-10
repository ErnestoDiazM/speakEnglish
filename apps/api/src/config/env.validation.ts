import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  Validate,
  validateSync,
  ValidateIf,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { parseLlmProviders } from '../llm/llm-providers';
import { MAX_QUOTA_VALUE, parseQuotaOverrides } from '../quota/quota-limits';

@ValidatorConstraint({ name: 'quotaOverrides', async: false })
class QuotaOverridesConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    try {
      parseQuotaOverrides(String(value));
      return true;
    } catch {
      return false;
    }
  }

  defaultMessage(): string {
    return 'QUOTA_OVERRIDES must be a JSON object {"provider:model:metric": integer} that only lowers known default limits (not app:*:REQUESTS)';
  }
}

@ValidatorConstraint({ name: 'llmProviders', async: false })
class LlmProvidersConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    try {
      parseLlmProviders(String(value));
      return true;
    } catch {
      return false;
    }
  }

  defaultMessage(): string {
    return 'LLM_PROVIDERS must be a comma-separated list of groq, gemini, openrouter';
  }
}

/** Trims strings: a CRLF `.env` written on Windows leaves a trailing `\r` in values. */
function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** `https://app.example/` and `https://app.example` must match CORS' exact-origin comparison. */
function toOrigin({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  try {
    return new URL(value.trim()).origin;
  } catch {
    return value; // left as is: IsUrl reports it
  }
}

/** Env values are strings: only "true" and "false" are accepted for booleans. */
function toBoolean({ value }: { value: unknown }): unknown {
  return value === 'true' ? true : value === 'false' ? false : value;
}

export class EnvironmentVariables {
  @IsOptional()
  @IsString()
  NODE_ENV?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  PORT: number = 3001;

  @Transform(toOrigin)
  @IsUrl({ require_tld: false })
  WEB_ORIGIN!: string;

  @IsString()
  DATABASE_URL!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  RATE_LIMIT_PER_IP_PER_HOUR: number = 30;

  /** Stricter per-IP limit for POST /api/chat, on top of the global one. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  CHAT_RATE_LIMIT_PER_HOUR: number = 20;

  /** Chats streaming at the same time, across all clients (each client also gets only one). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  CHAT_MAX_CONCURRENT: number = 10;

  /** Stricter per-IP limit for POST /api/hint, on top of the global one. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  HINT_RATE_LIMIT_PER_HOUR: number = 10;

  /** Stricter per-IP limit for POST /api/transcribe, on top of the global one. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  TRANSCRIBE_RATE_LIMIT_PER_HOUR: number = 30;

  /** Transcriptions running at the same time, across all clients (each client also gets only one). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  TRANSCRIBE_MAX_CONCURRENT: number = 5;

  /**
   * Secret that salts the client hash stored in the quota table (HMAC-SHA256). Required, at least
   * 32 characters, in production; elsewhere optional (see SpeechModule). Never logged.
   */
  @ValidateIf(
    (env: EnvironmentVariables) =>
      env.NODE_ENV === 'production' || env.CLIENT_HASH_SECRET !== undefined,
  )
  @IsString()
  @MinLength(32)
  CLIENT_HASH_SECRET?: string;

  /** Audio seconds one client (IP, IPv6 as /64) may transcribe per UTC day. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(86_400)
  TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY: number = 600;

  /** Text operations (chat turns plus hints) one client may make per UTC day. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  CLIENT_TEXT_REQUESTS_PER_DAY: number = 120;

  /** Sessions one client (IP, IPv6 as /64) may create per UTC day. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000)
  SESSIONS_PER_CLIENT_PER_DAY: number = 10;

  /** Sessions the whole app may create per UTC day (global cap, on top of the per-client one). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  SESSIONS_PER_DAY: number = 2000;

  /** Stricter per-IP limit for the /api/sessions routes, on top of the global one. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  SESSION_RATE_LIMIT_PER_HOUR: number = 20;

  /** LLM summaries the whole app may produce per UTC day; 0 turns LLM summaries off (local only). */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000)
  SUMMARIES_PER_DAY: number = 100;

  /** Days a session survives after its last turn before the retention job deletes it. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  SESSION_RETENTION_DAYS: number = 7;

  /** Runs the retention job (at boot and every 6 h). Tests turn it off. */
  @Transform(toBoolean)
  @IsBoolean()
  RETENTION_ENABLED: boolean = true;

  /**
   * Proxies in front of the API whose X-Forwarded-For is trusted. 0 = none (the safe default).
   * Dokploy behind Traefik: 1. Cloudflare + Traefik: 2.
   */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(5)
  TRUST_PROXY_HOPS: number = 0;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  GROQ_API_KEY?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  GEMINI_API_KEY?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  OPENROUTER_API_KEY?: string;

  /**
   * Global cap of text requests per UTC day. Required (at least 1) in production, because without
   * it the chat refuses every call; elsewhere optional.
   */
  @ValidateIf(
    (env: EnvironmentVariables) =>
      env.NODE_ENV === 'production' || env.APP_REQUESTS_PER_DAY !== undefined,
  )
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_QUOTA_VALUE)
  APP_REQUESTS_PER_DAY?: number;

  @IsOptional()
  @Validate(QuotaOverridesConstraint)
  QUOTA_OVERRIDES?: string;

  /** Order of this list is the fallback order. */
  @Validate(LlmProvidersConstraint)
  LLM_PROVIDERS: string = 'groq,gemini,openrouter';

  /** Checks at boot that OpenRouter models cost 0/0. Off by default in tests (no network). */
  @Transform(toBoolean)
  @IsBoolean()
  LLM_VERIFY_FREE_MODELS: boolean = process.env.NODE_ENV !== 'test';

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  LLM_TIMEOUT_MS: number = 30_000;

  /** Upper bound of any call's output (each call asks for its own, lower `maxTokens`). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4096)
  LLM_MAX_TOKENS: number = 1500;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, withoutEmptyValues(config), {
    enableImplicitConversion: false,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    throw new Error(`Invalid environment variables:\n${errors.map((e) => e.toString()).join('')}`);
  }
  return validated;
}

/** `.env.example` ships blank values: a blank variable means "not set". */
function withoutEmptyValues(config: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(config).filter(([, value]) => value !== ''));
}

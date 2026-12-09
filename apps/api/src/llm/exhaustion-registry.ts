import { Injectable } from '@nestjs/common';
import { secondsUntilQuotaReset } from '../quota/quota.domain';
import { quotaModelFor } from './llm-chain';
import type { ChainEntry } from './free-models';

/** A 429 whose Retry-After is at most this long is a short wait; longer means "until the day reset". */
export const SHORT_WAIT_SECONDS = 60;

/**
 * In-memory "do not call before" marks set from provider 429s. It lives here and not in QuotaService
 * because it is a transient provider signal, not accounting: losing it on restart costs at most one
 * extra 429 per replica, whereas the daily budget (PostgreSQL) stays authoritative.
 */
@Injectable()
export class ExhaustionRegistry {
  private readonly blockedUntil = new Map<string, number>();

  markExhausted(entry: ChainEntry, retryAfterSeconds: number | undefined, now = Date.now()): void {
    const seconds = this.waitSeconds(entry, retryAfterSeconds, now);
    this.blockedUntil.set(this.keyOf(entry), now + seconds * 1000);
  }

  /** A missing Retry-After is a short wait; 0, negative or NaN still blocks for at least 1 s. */
  private waitSeconds(
    entry: ChainEntry,
    retryAfterSeconds: number | undefined,
    now: number,
  ): number {
    if (retryAfterSeconds === undefined) {
      return SHORT_WAIT_SECONDS;
    }
    if (Number.isNaN(retryAfterSeconds) || retryAfterSeconds < 1) {
      return 1;
    }
    return retryAfterSeconds <= SHORT_WAIT_SECONDS
      ? retryAfterSeconds
      : secondsUntilQuotaReset(entry.provider, new Date(now));
  }

  /** Whole seconds left on the mark, or 0 if the entry may be called. */
  remainingSeconds(entry: ChainEntry, now = Date.now()): number {
    const until = this.blockedUntil.get(this.keyOf(entry));
    if (until === undefined || until <= now) {
      return 0;
    }
    return Math.ceil((until - now) / 1000);
  }

  private keyOf(entry: ChainEntry): string {
    return `${entry.provider}:${quotaModelFor(entry)}`;
  }
}

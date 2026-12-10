import { Inject, Injectable, Logger } from '@nestjs/common';
import { findQuotaLimit, type QuotaLimits, quotaLimitKey } from './quota-limits';
import {
  PROVIDER_RESET_TIME_ZONES,
  type QuotaDay,
  type QuotaKey,
  type QuotaMetric,
  type QuotaProvider,
  type QuotaTicket,
} from './quota.domain';
import { QuotaStoreUnavailableError } from './quota.errors';
import { QuotaRepository } from './quota.repository';

export const QUOTA_LIMITS = Symbol('QUOTA_LIMITS');

const MS_PER_DAY = 86_400_000;

@Injectable()
export class QuotaService {
  private readonly logger = new Logger(QuotaService.name);

  constructor(
    private readonly repository: QuotaRepository,
    @Inject(QUOTA_LIMITS) private readonly limits: QuotaLimits,
  ) {}

  /**
   * Reserves `amount` of the daily budget before calling a provider. Returns null when there is no
   * budget (not configured, zero or exhausted). Throws QuotaStoreUnavailableError if the store is
   * down: never allows a call it could not account for.
   */
  async reserve(
    provider: QuotaProvider,
    model: string,
    metric: QuotaMetric,
    amount: number,
  ): Promise<QuotaTicket | null> {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new RangeError('Quota amount must be a positive integer');
    }
    const key: QuotaKey = { provider, model, metric };
    const limit = findQuotaLimit(this.limits, key) ?? 0;
    if (limit === 0) {
      return null;
    }
    const day = this.currentDay(provider);
    const reserved = await this.guardStore(() =>
      this.repository.tryReserve({ ...key, day, amount, limit }),
    );
    return reserved ? { ...key, day, amount } : null;
  }

  /**
   * Replaces the reservation with the real consumption. If the store fails the reservation simply
   * stays counted (conservative), so the error is logged and not propagated.
   */
  async settle(ticket: QuotaTicket, consumedAmount: number): Promise<void> {
    const { provider, model, metric, day, amount } = ticket;
    try {
      await this.repository.settle({
        provider,
        model,
        metric,
        day,
        reserved: amount,
        consumed: Math.max(0, Math.round(consumedAmount)),
      });
    } catch (error) {
      this.logger.error(`Could not settle quota ${quotaLimitKey(ticket)}: ${String(error)}`);
    }
  }

  /**
   * Deletes usage rows older than `daysToKeep` days (UTC). Keep at least 2 so the day of a provider
   * that resets in a time zone behind UTC (Gemini) is never purged while it is still current.
   * Throws QuotaStoreUnavailableError if the store is down; returns the rows deleted.
   */
  async purgeOlderThan(daysToKeep: number, now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - daysToKeep * MS_PER_DAY);
    return this.guardStore(() => this.repository.deleteBefore(cutoff.toISOString().slice(0, 10)));
  }

  private currentDay(provider: QuotaProvider): QuotaDay {
    // The en-CA locale formats dates as YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: PROVIDER_RESET_TIME_ZONES[provider],
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  private async guardStore<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      this.logger.error(`Quota store failure: ${String(error)}`);
      throw new QuotaStoreUnavailableError();
    }
  }
}

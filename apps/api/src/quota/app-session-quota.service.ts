import { Injectable, Logger } from '@nestjs/common';
import { AllProvidersExhaustedError } from '../llm/llm.errors';
import {
  ANY_MODEL,
  APP_QUOTA_PROVIDER,
  type QuotaTicket,
  secondsUntilQuotaReset,
} from './quota.domain';
import { QuotaService } from './quota.service';

/**
 * Daily cap of sessions the whole app may create (SESSIONS_PER_DAY), so many clients cannot fill
 * the database or the chat budget by opening sessions. It lives under `app:*:SESSIONS`.
 */
@Injectable()
export class AppSessionQuotaService {
  private readonly logger = new Logger(AppSessionQuotaService.name);

  constructor(private readonly quota: QuotaService) {}

  /**
   * Reserves 1 session. When the day's budget is spent it throws AllProvidersExhaustedError, the
   * error the app already uses for its global caps: 429 QUOTA_EXHAUSTED with Retry-After until the
   * UTC reset, which the web client already shows as "today's free quota is used up".
   */
  async reserve(): Promise<QuotaTicket> {
    const ticket = await this.quota.reserve(APP_QUOTA_PROVIDER, ANY_MODEL, 'SESSIONS', 1);
    if (!ticket) {
      this.logger.warn('App daily session budget spent');
      throw new AllProvidersExhaustedError(secondsUntilQuotaReset(APP_QUOTA_PROVIDER));
    }
    return ticket;
  }

  /** Counts the session when it was created; gives the unit back when creation failed. */
  async settle(ticket: QuotaTicket, created: boolean): Promise<void> {
    await this.quota.settle(ticket, created ? 1 : 0);
  }
}

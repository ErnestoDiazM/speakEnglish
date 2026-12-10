import { Inject, Injectable, Logger } from '@nestjs/common';
import { clientDailyLimitException } from '../common/client-daily-limit';
import { CLIENT_HASH_SECRET } from '../common/client-hash-secret';
import { hashClientKey } from '../common/client-tracker';
import { AllProvidersExhaustedError } from '../llm/llm.errors';
import { CLIENT_QUOTA_PROVIDER, type QuotaTicket, secondsUntilQuotaReset } from './quota.domain';
import { QuotaService } from './quota.service';

/**
 * Daily cap of text operations (chat turns and hints) per client, so one IP cannot spend the
 * whole app budget. Same HMAC client hash as the audio cap; the IP never reaches the database.
 */
@Injectable()
export class ClientTextQuotaService {
  private readonly logger = new Logger(ClientTextQuotaService.name);

  constructor(
    private readonly quota: QuotaService,
    @Inject(CLIENT_HASH_SECRET) private readonly clientHashSecret: string,
  ) {}

  /** Reserves 1 request before calling the router; 429 CLIENT_DAILY_LIMIT when spent. */
  async reserve(clientKey: string): Promise<QuotaTicket> {
    const hash = hashClientKey(clientKey, this.clientHashSecret);
    const ticket = await this.quota.reserve(CLIENT_QUOTA_PROVIDER, hash, 'REQUESTS', 1);
    if (!ticket) {
      this.logger.warn('Client daily text allowance spent');
      throw clientDailyLimitException(
        'You have used your daily practice allowance. Please try again tomorrow.',
        secondsUntilQuotaReset(CLIENT_QUOTA_PROVIDER),
      );
    }
    return ticket;
  }

  /**
   * Charges 1 unless the router failed with AllProvidersExhaustedError: that means the client got
   * nothing, so retrying later must not cost it allowance (the router already charged the app and
   * provider budgets for any call it really made). Any other outcome (success, stream failure,
   * client left early) counts 1.
   */
  async settle(ticket: QuotaTicket, failure?: unknown): Promise<void> {
    await this.quota.settle(ticket, failure instanceof AllProvidersExhaustedError ? 0 : 1);
  }

  /** Gives the unit back: the operation was never attempted (e.g. the global budget refused it). */
  async release(ticket: QuotaTicket): Promise<void> {
    await this.quota.settle(ticket, 0);
  }
}

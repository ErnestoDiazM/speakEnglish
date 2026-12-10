import { Inject, Injectable, Logger } from '@nestjs/common';
import { clientDailyLimitException } from '../common/client-daily-limit';
import { CLIENT_HASH_SECRET } from '../common/client-hash-secret';
import { hashClientKey } from '../common/client-tracker';
import { CLIENT_QUOTA_PROVIDER, type QuotaTicket, secondsUntilQuotaReset } from './quota.domain';
import { QuotaService } from './quota.service';

/**
 * Daily cap of sessions a client may create. It lives in `quota_usage` under the client hash
 * (never the IP), so no client identifier is stored next to the session or its text.
 */
@Injectable()
export class ClientSessionQuotaService {
  private readonly logger = new Logger(ClientSessionQuotaService.name);

  constructor(
    private readonly quota: QuotaService,
    @Inject(CLIENT_HASH_SECRET) private readonly clientHashSecret: string,
  ) {}

  /** Reserves 1 session; 429 CLIENT_DAILY_LIMIT when the client has created its share today. */
  async reserve(clientKey: string): Promise<QuotaTicket> {
    const hash = hashClientKey(clientKey, this.clientHashSecret);
    const ticket = await this.quota.reserve(CLIENT_QUOTA_PROVIDER, hash, 'SESSIONS', 1);
    if (!ticket) {
      this.logger.warn('Client daily session allowance spent');
      throw clientDailyLimitException(
        'You have started all the practice sessions allowed today. Please try again tomorrow.',
        secondsUntilQuotaReset(CLIENT_QUOTA_PROVIDER),
      );
    }
    return ticket;
  }

  /** Counts the session when it was created; gives the unit back when creation failed. */
  async settle(ticket: QuotaTicket, created: boolean): Promise<void> {
    await this.quota.settle(ticket, created ? 1 : 0);
  }
}

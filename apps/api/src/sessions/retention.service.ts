import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { QuotaService } from '../quota/quota.service';
import { SessionRepository } from './session.repository';
import { QUOTA_USAGE_RETENTION_DAYS, RETENTION_INTERVAL_MS } from './sessions.constants';

export const RETENTION_SETTINGS = Symbol('RETENTION_SETTINGS');

export interface RetentionSettings {
  enabled: boolean;
  sessionRetentionDays: number;
}

const MS_PER_DAY = 86_400_000;

/**
 * Deletes what the privacy notice promises to forget: sessions untouched for
 * `sessionRetentionDays` (turns cascade) and old `quota_usage` rows. Runs at boot and every 6 h
 * with a plain interval (a single job does not justify @nestjs/schedule). Deleting is idempotent,
 * so overlapping instances only repeat work. Logs counts only, never data.
 */
@Injectable()
export class RetentionService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RetentionService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly sessions: SessionRepository,
    private readonly quota: QuotaService,
    @Inject(RETENTION_SETTINGS) private readonly settings: RetentionSettings,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.settings.enabled) {
      this.logger.warn('retention job disabled (RETENTION_ENABLED=false)');
      return;
    }
    void this.purge();
    this.timer = setInterval(() => void this.purge(), RETENTION_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Never throws: a failed run is logged and the next tick tries again. */
  async purge(now: Date = new Date()): Promise<void> {
    try {
      const cutoff = new Date(now.getTime() - this.settings.sessionRetentionDays * MS_PER_DAY);
      const sessions = await this.sessions.deleteStale(cutoff);
      const quotaRows = await this.quota.purgeOlderThan(QUOTA_USAGE_RETENTION_DAYS, now);
      this.logger.log(`retention sessionsDeleted=${sessions} quotaRowsDeleted=${quotaRows}`);
    } catch (error) {
      this.logger.warn(
        `retention run failed error=${error instanceof Error ? error.name : 'unknown'}`,
      );
    }
  }
}

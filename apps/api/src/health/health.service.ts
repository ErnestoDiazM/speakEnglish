import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DrainService } from '../common/drain.service';
import { HealthRepository } from './health.repository';

export interface HealthSnapshot {
  uptimeSeconds: number;
  checkedAt: Date;
}

export const READINESS_TIMEOUT_MS = 2000;
const NOT_READY_MESSAGE = 'Service is not ready';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly repository: HealthRepository,
    private readonly drain: DrainService,
  ) {}

  /** Liveness: the process is up. Never touches the database. */
  check(): HealthSnapshot {
    return { uptimeSeconds: process.uptime(), checkedAt: new Date() };
  }

  /** Readiness: throws 503 (without details) while draining or if the database does not answer in time. */
  async assertReady(): Promise<void> {
    if (this.drain.isDraining) {
      throw this.notReady();
    }
    try {
      await this.withTimeout(this.repository.ping());
    } catch (error) {
      this.logger.warn(`readiness check failed: ${errorKind(error)}`);
      throw this.notReady();
    }
  }

  private notReady(): HttpException {
    return new HttpException(NOT_READY_MESSAGE, HttpStatus.SERVICE_UNAVAILABLE);
  }

  private withTimeout(operation: Promise<void>): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), READINESS_TIMEOUT_MS);
    });
    return Promise.race([operation, timeout]).finally(() => clearTimeout(timer));
  }
}

/** Name and code only: driver messages may carry the connection string (host, user, password). */
function errorKind(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'non-error exception';
  }
  const { code } = error as { code?: unknown };
  return typeof code === 'string' ? `${error.name} code=${code}` : error.name;
}

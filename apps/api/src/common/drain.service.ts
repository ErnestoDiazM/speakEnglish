import {
  type BeforeApplicationShutdown,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Server } from 'node:http';

/** Longest wait for in-flight streams on shutdown; Dokploy/Docker's SIGKILL grace is 30 s. */
export const DRAIN_TIMEOUT_MS = 25_000;

const SHUTTING_DOWN_MESSAGE = 'The service is restarting. Please try again in a moment.';

/**
 * Counts in-flight long operations (chat, hint, summary, transcription) and, on shutdown, stops
 * accepting new ones (503) and waits for the active ones to finish before the app closes. Runs in
 * beforeApplicationShutdown, i.e. before Prisma disconnects (onApplicationShutdown).
 */
@Injectable()
export class DrainService implements BeforeApplicationShutdown {
  private readonly logger = new Logger(DrainService.name);
  private active = 0;
  private draining = false;
  private onIdle: (() => void) | undefined;

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  get isDraining(): boolean {
    return this.draining;
  }

  /** Registers an operation and returns its idempotent `end`; throws 503 while draining. */
  begin(): () => void {
    if (this.draining) {
      throw new HttpException(SHUTTING_DOWN_MESSAGE, HttpStatus.SERVICE_UNAVAILABLE);
    }
    this.active += 1;
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      this.active -= 1;
      if (this.active === 0) this.onIdle?.();
    };
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.draining = true;
    await this.waitUntilIdle();
    this.httpServer()?.closeIdleConnections();
  }

  private waitUntilIdle(): Promise<void> {
    if (this.active === 0) return Promise.resolve();
    this.logger.log(`draining ${this.active} active operation(s)`);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.logger.warn(`drain timed out with ${this.active} operation(s) still active`);
        this.onIdle = undefined;
        resolve();
      }, DRAIN_TIMEOUT_MS);
      this.onIdle = () => {
        clearTimeout(timer);
        this.onIdle = undefined;
        resolve();
      };
    });
  }

  private httpServer(): Server | undefined {
    return this.httpAdapterHost.httpAdapter?.getHttpServer() as Server | undefined;
  }
}

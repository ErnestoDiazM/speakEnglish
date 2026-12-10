import { HttpException, HttpStatus } from '@nestjs/common';
import type { DrainService } from './drain.service';

/**
 * Caps in-flight operations: at most `maxGlobal` overall and ONE per client key. Checked before the
 * LLM or STT provider is called, so a client opening many slow requests cannot burn the shared
 * free quota. Every held slot is also registered with the DrainService, so shutdown waits for it.
 */
export class ClientConcurrencyLimiter {
  private readonly activeClients = new Set<string>();

  constructor(
    private readonly maxGlobal: number,
    private readonly busyMessage: string,
    private readonly drain: DrainService,
  ) {}

  /** Returns an idempotent `release`; throws 503 while shutting down, 429 when a cap is reached. */
  acquire(clientKey: string): () => void {
    const endDrainTracking = this.drain.begin();
    if (this.activeClients.size >= this.maxGlobal || this.activeClients.has(clientKey)) {
      endDrainTracking();
      throw new HttpException(this.busyMessage, HttpStatus.TOO_MANY_REQUESTS);
    }
    this.activeClients.add(clientKey);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.activeClients.delete(clientKey);
      endDrainTracking();
    };
  }
}

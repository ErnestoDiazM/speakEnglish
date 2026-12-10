import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Caps in-flight operations: at most `maxGlobal` overall and ONE per client key. Checked before the
 * LLM or STT provider is called, so a client opening many slow requests cannot burn the shared
 * free quota.
 */
export class ClientConcurrencyLimiter {
  private readonly activeClients = new Set<string>();

  constructor(
    private readonly maxGlobal: number,
    private readonly busyMessage: string,
  ) {}

  /** Returns an idempotent `release`; throws 429 TOO_MANY_REQUESTS when a cap is reached. */
  acquire(clientKey: string): () => void {
    if (this.activeClients.size >= this.maxGlobal || this.activeClients.has(clientKey)) {
      throw new HttpException(this.busyMessage, HttpStatus.TOO_MANY_REQUESTS);
    }
    this.activeClients.add(clientKey);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.activeClients.delete(clientKey);
    };
  }
}

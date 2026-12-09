import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';

export const CHAT_MAX_CONCURRENT = Symbol('CHAT_MAX_CONCURRENT');

const BUSY_MESSAGE = 'Too many chats in progress. Please try again in a moment.';

/**
 * Caps in-flight chats: at most `maxGlobal` overall and ONE per client key. Checked before the
 * LLM is called, so a client opening many slow streams cannot burn the shared free quota.
 */
@Injectable()
export class ChatConcurrencyService {
  private readonly activeClients = new Set<string>();

  constructor(@Inject(CHAT_MAX_CONCURRENT) private readonly maxGlobal: number) {}

  /** Returns an idempotent `release`; throws 429 TOO_MANY_REQUESTS when a cap is reached. */
  acquire(clientKey: string): () => void {
    if (this.activeClients.size >= this.maxGlobal || this.activeClients.has(clientKey)) {
      throw new HttpException(BUSY_MESSAGE, HttpStatus.TOO_MANY_REQUESTS);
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

import { Inject, Injectable } from '@nestjs/common';
import { ClientConcurrencyLimiter } from '../common/client-concurrency-limiter';
import { DrainService } from '../common/drain.service';

export const CHAT_MAX_CONCURRENT = Symbol('CHAT_MAX_CONCURRENT');

const BUSY_MESSAGE = 'Too many chats in progress. Please try again in a moment.';

/** Caps in-flight chats: `maxGlobal` overall and one per client. */
@Injectable()
export class ChatConcurrencyService extends ClientConcurrencyLimiter {
  constructor(@Inject(CHAT_MAX_CONCURRENT) maxGlobal: number, drain: DrainService) {
    super(maxGlobal, BUSY_MESSAGE, drain);
  }
}

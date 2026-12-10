import { Inject, Injectable } from '@nestjs/common';
import { ClientConcurrencyLimiter } from '../common/client-concurrency-limiter';

export const TRANSCRIBE_MAX_CONCURRENT = Symbol('TRANSCRIBE_MAX_CONCURRENT');

const BUSY_MESSAGE = 'Too many transcriptions in progress. Please try again in a moment.';

/** Caps in-flight transcriptions: `maxGlobal` overall and one per client. */
@Injectable()
export class TranscribeConcurrencyService extends ClientConcurrencyLimiter {
  constructor(@Inject(TRANSCRIBE_MAX_CONCURRENT) maxGlobal: number) {
    super(maxGlobal, BUSY_MESSAGE);
  }
}

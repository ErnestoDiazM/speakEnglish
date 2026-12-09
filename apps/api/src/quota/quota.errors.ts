import { ServiceUnavailableException } from '@nestjs/common';

/** The quota store could not be reached: access fails closed and the API answers 503. */
export class QuotaStoreUnavailableError extends ServiceUnavailableException {
  constructor() {
    super('Quota store unavailable');
  }
}

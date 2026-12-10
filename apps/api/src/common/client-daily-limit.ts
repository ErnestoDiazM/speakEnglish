import { HttpStatus } from '@nestjs/common';
import { RetryAfterHttpException } from './retry-after-http.exception';

/** Error code of the per-client daily cap (audio seconds or text requests). */
export const CLIENT_DAILY_LIMIT_CODE = 'CLIENT_DAILY_LIMIT';

/** 429 CLIENT_DAILY_LIMIT with `Retry-After` set to the seconds left until the UTC reset. */
export function clientDailyLimitException(
  message: string,
  retryAfter: number,
): RetryAfterHttpException {
  return new RetryAfterHttpException(
    HttpStatus.TOO_MANY_REQUESTS,
    CLIENT_DAILY_LIMIT_CODE,
    message,
    retryAfter,
  );
}

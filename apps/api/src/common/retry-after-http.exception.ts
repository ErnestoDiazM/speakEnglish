import type { HttpStatus } from '@nestjs/common';
import { CodedHttpException } from './coded-http.exception';

/** A coded HttpException that tells the client when to retry (`Retry-After`, in seconds). */
export class RetryAfterHttpException extends CodedHttpException {
  constructor(
    status: HttpStatus,
    code: string,
    message: string,
    readonly retryAfter: number,
  ) {
    super(status, code, message);
  }
}

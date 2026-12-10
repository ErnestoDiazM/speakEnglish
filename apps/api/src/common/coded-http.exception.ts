import { HttpException, type HttpStatus } from '@nestjs/common';

/** An HttpException with its own stable machine-readable `code` (e.g. AUDIO_TOO_LONG). */
export class CodedHttpException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
  ) {
    super(message, status);
  }
}

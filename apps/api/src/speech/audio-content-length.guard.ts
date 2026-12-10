import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { CodedHttpException } from '../common/coded-http.exception';
import { MAX_AUDIO_BYTES, MULTIPART_OVERHEAD_BYTES } from './speech.constants';

const MAX_BODY_BYTES = MAX_AUDIO_BYTES + MULTIPART_OVERHEAD_BYTES;
const DIGITS_ONLY = /^\d+$/;

/**
 * Rejects with 413 before multer buffers the upload in memory: Content-Length must be present,
 * numeric and within MAX_AUDIO_BYTES plus the multipart overhead. (Chunked uploads have no length
 * and are refused too.)
 */
@Injectable()
export class AudioContentLengthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const header = context.switchToHttp().getRequest<Request>().headers['content-length'];
    if (header === undefined || !DIGITS_ONLY.test(header) || Number(header) > MAX_BODY_BYTES) {
      throw new CodedHttpException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'PAYLOAD_TOO_LARGE',
        'The audio upload is missing its size or is too large.',
      );
    }
    return true;
  }
}

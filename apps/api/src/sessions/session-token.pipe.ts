import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { isValidSessionToken } from './sessions.constants';

/** Validates the `X-Session-Token` header: required, base64url characters, bounded length. */
@Injectable()
export class SessionTokenPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (!isValidSessionToken(value)) {
      throw new BadRequestException('A valid X-Session-Token header is required');
    }
    return value;
  }
}

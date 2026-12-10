import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { MAX_SESSION_TOKEN_CHARS, SESSION_TOKEN_PATTERN } from './sessions.constants';

/** Validates the `X-Session-Token` header: required, base64url characters, bounded length. */
@Injectable()
export class SessionTokenPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (
      typeof value !== 'string' ||
      value.length === 0 ||
      value.length > MAX_SESSION_TOKEN_CHARS ||
      !SESSION_TOKEN_PATTERN.test(value)
    ) {
      throw new BadRequestException('A valid X-Session-Token header is required');
    }
    return value;
  }
}

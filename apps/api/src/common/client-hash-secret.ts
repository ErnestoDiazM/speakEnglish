import { Logger } from '@nestjs/common';
import { randomBytes } from 'node:crypto';

export const CLIENT_HASH_SECRET = Symbol('CLIENT_HASH_SECRET');

/**
 * Secret for the client hash. Without CLIENT_HASH_SECRET (dev/test only: env validation requires
 * it in production) a random key lives as long as the process, so restarting resets the
 * per-client counters (audio and text). The value is never logged.
 */
export function resolveClientHashSecret(configured: string | undefined): string {
  if (configured) {
    return configured;
  }
  new Logger('ClientHash').warn(
    'CLIENT_HASH_SECRET is not set: using a random key for this process',
  );
  return randomBytes(32).toString('hex');
}

import { Logger } from '@nestjs/common';
import { randomBytes } from 'node:crypto';

/**
 * Secret for the client hash. Without CLIENT_HASH_SECRET (dev/test only: env validation requires
 * it in production) a random key lives as long as the process, so restarting resets the
 * per-client counters. The value is never logged.
 */
export function resolveClientHashSecret(configured: string | undefined): string {
  if (configured) {
    return configured;
  }
  new Logger('SpeechModule').warn(
    'CLIENT_HASH_SECRET is not set: using a random key for this process',
  );
  return randomBytes(32).toString('hex');
}

import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation';
import { CLIENT_HASH_SECRET, resolveClientHashSecret } from './client-hash-secret';

/**
 * One secret per process shared by every per-client counter (audio and text): Nest builds a
 * module once, so the random dev fallback is the same everywhere.
 */
@Module({
  providers: [
    {
      provide: CLIENT_HASH_SECRET,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): string =>
        resolveClientHashSecret(config.get('CLIENT_HASH_SECRET', { infer: true })),
    },
  ],
  exports: [CLIENT_HASH_SECRET],
})
export class ClientHashModule {}

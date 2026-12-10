import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation';
import { overriddenQuotaKeys, resolveQuotaLimits } from './quota-limits';
import { QuotaRepository } from './quota.repository';
import { QUOTA_LIMITS, QuotaService } from './quota.service';

@Module({
  providers: [
    QuotaRepository,
    QuotaService,
    {
      provide: QUOTA_LIMITS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => {
        const overrides = config.get('QUOTA_OVERRIDES', { infer: true });
        const overridden = overriddenQuotaKeys(overrides);
        if (overridden.length > 0) {
          new Logger('QuotaModule').warn(`QUOTA_OVERRIDES lowers limits: ${overridden.join(', ')}`);
        }
        return resolveQuotaLimits(
          overrides,
          config.get('APP_REQUESTS_PER_DAY', { infer: true }),
          config.get('TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY', { infer: true }),
        );
      },
    },
  ],
  exports: [QuotaService, QUOTA_LIMITS],
})
export class QuotaModule {}

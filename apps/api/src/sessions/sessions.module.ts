import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatConcurrencyModule } from '../conversation/chat-concurrency.module';
import type { EnvironmentVariables } from '../config/env.validation';
import { LlmModule } from '../llm/llm.module';
import { QuotaModule } from '../quota/quota.module';
import { RETENTION_SETTINGS, RetentionService } from './retention.service';
import { SessionRepository } from './session.repository';
import { SessionTurnRecorder } from './session-turn-recorder';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';
import { SummaryService } from './summary/summary.service';

@Module({
  imports: [QuotaModule, LlmModule, ChatConcurrencyModule],
  controllers: [SessionsController],
  providers: [
    SessionRepository,
    SessionsService,
    SessionTurnRecorder,
    SummaryService,
    RetentionService,
    {
      provide: RETENTION_SETTINGS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        enabled: config.get('RETENTION_ENABLED', { infer: true }),
        sessionRetentionDays: config.get('SESSION_RETENTION_DAYS', { infer: true }),
      }),
    },
  ],
  exports: [SessionsService, SessionTurnRecorder],
})
export class SessionsModule {}

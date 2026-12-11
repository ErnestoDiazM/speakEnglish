import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { normalizeClientIp } from './common/client-tracker';
import { DrainModule } from './common/drain.module';
import { RetryAfterThrottlerGuard } from './common/retry-after-throttler.guard';
import { type EnvironmentVariables, validateEnv } from './config/env.validation';
import { ConversationController } from './conversation/conversation.controller';
import { ConversationModule } from './conversation/conversation.module';
import { HealthModule } from './health/health.module';
import { HintController } from './hint/hint.controller';
import { HintModule } from './hint/hint.module';
import { LlmModule } from './llm/llm.module';
import { PrismaModule } from './prisma/prisma.module';
import { QuotaModule } from './quota/quota.module';
import { SessionsController } from './sessions/sessions.controller';
import { SessionsModule } from './sessions/sessions.module';
import { SpeechController } from './speech/speech.controller';
import { SpeechModule } from './speech/speech.module';

const ONE_HOUR_MS = 60 * 60 * 1000;

@Module({
  imports: [
    // The .env lives at the monorepo root; dev scripts run from apps/api.
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        // IPv6 clients are grouped by /64 so rotating addresses inside a prefix does not evade limits.
        getTracker: (req: Record<string, unknown>) =>
          normalizeClientIp(req.ip as string | undefined),
        throttlers: [
          { ttl: ONE_HOUR_MS, limit: config.get('RATE_LIMIT_PER_IP_PER_HOUR', { infer: true }) },
          // Stricter bucket that only counts the chat route; the global one still applies to it too.
          {
            name: 'chat',
            ttl: ONE_HOUR_MS,
            limit: config.get('CHAT_RATE_LIMIT_PER_HOUR', { infer: true }),
            skipIf: (context) => context.getClass() !== ConversationController,
          },
          {
            name: 'hint',
            ttl: ONE_HOUR_MS,
            limit: config.get('HINT_RATE_LIMIT_PER_HOUR', { infer: true }),
            skipIf: (context) => context.getClass() !== HintController,
          },
          {
            name: 'sessions',
            ttl: ONE_HOUR_MS,
            limit: config.get('SESSION_RATE_LIMIT_PER_HOUR', { infer: true }),
            skipIf: (context) => context.getClass() !== SessionsController,
          },
          {
            name: 'transcribe',
            ttl: ONE_HOUR_MS,
            limit: config.get('TRANSCRIBE_RATE_LIMIT_PER_HOUR', { infer: true }),
            skipIf: (context) => context.getClass() !== SpeechController,
          },
        ],
      }),
    }),
    DrainModule,
    PrismaModule,
    QuotaModule,
    LlmModule,
    ConversationModule,
    HintModule,
    SessionsModule,
    SpeechModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: RetryAfterThrottlerGuard }],
})
export class AppModule {}

import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { RequestIdMiddleware } from './common/request-id.middleware';
import { type EnvironmentVariables, validateEnv } from './config/env.validation';
import { HealthModule } from './health/health.module';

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
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => [
        { ttl: ONE_HOUR_MS, limit: config.get('RATE_LIMIT_PER_IP_PER_HOUR', { infer: true }) },
      ],
    }),
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*path');
  }
}

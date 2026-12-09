import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import type { EnvironmentVariables } from './config/env.validation';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  const config = app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);
  // Explicit instead of Node's defaults: a whole request (headers + body, <= 16 KB) must arrive
  // within 60 s and its headers within 20 s, which bounds slow-loris connections. They do not
  // limit the SSE response, so long tutor streams are unaffected.
  const server = app.getHttpServer() as Server;
  server.requestTimeout = 60_000;
  server.headersTimeout = 20_000;
  await app.listen(config.get('PORT', { infer: true }));
}

void bootstrap();

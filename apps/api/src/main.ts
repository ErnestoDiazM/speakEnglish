import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import type { EnvironmentVariables } from './config/env.validation';

/** One JSON object per line in production (what Dokploy/Docker collect); readable text elsewhere. */
function productionLogger(): ConsoleLogger | undefined {
  return process.env.NODE_ENV === 'production'
    ? new ConsoleLogger({ json: true, colors: false })
    : undefined;
}

async function bootstrap(): Promise<void> {
  const logger = productionLogger();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, logger ? { logger } : {});
  configureApp(app);
  const config = app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);
  // Explicit instead of Node's defaults. requestTimeout is the slow-loris defense: a whole request
  // (headers + body, <= ~316 KB) must arrive within 60 s, and it also cuts slow headers at 60 s
  // (headersTimeout is higher on purpose, so requestTimeout fires first). It does not limit the SSE
  // response, so long tutor streams are unaffected. Behind Traefik, keepAliveTimeout must exceed
  // the proxy's idle timeout (default 60 s): with Node's 5 s it closes connections Traefik is
  // about to reuse and answers 502 intermittently. headersTimeout must be above keepAliveTimeout.
  const server = app.getHttpServer() as Server;
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 60_000;
  await app.listen(config.get('PORT', { infer: true }));
}

void bootstrap();

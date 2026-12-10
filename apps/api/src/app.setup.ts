import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SESSION_TOKEN_HEADER } from '@speak/shared';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { accessLogMiddleware } from './common/access-log.middleware';
import { requestIdMiddleware } from './common/request-id.middleware';
import type { EnvironmentVariables } from './config/env.validation';

/** A chat turn is at most ~8 KB (12 x 600 chars + 500), so 16 KB leaves room for JSON overhead. */
const MAX_JSON_BODY = '16kb';

export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);

  app.use(requestIdMiddleware);
  app.use(accessLogMiddleware);
  // 0 ignores X-Forwarded-For (spoofable); N trusts exactly N proxy hops in front of the API.
  app.set('trust proxy', config.get('TRUST_PROXY_HOPS', { infer: true }));
  app.setGlobalPrefix('api');
  app.useBodyParser('json', { limit: MAX_JSON_BODY });
  app.use(helmet());
  // Retry-After is not a CORS-safelisted header: the web app needs it to tell when quota returns.
  // X-Session-Token is not safelisted either, so the preflight must allow it; the list is explicit
  // (content-type for the JSON bodies) instead of echoing whatever the preflight asks for.
  app.enableCors({
    origin: config.get('WEB_ORIGIN', { infer: true }),
    allowedHeaders: ['content-type', SESSION_TOKEN_HEADER],
    exposedHeaders: ['Retry-After'],
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
}

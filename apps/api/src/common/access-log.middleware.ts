import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { REQUEST_ID_HEADER } from './request-id.middleware';

const HEALTH_PATH_PREFIX = '/api/health';
const UNMATCHED_ROUTE = 'unmatched';

const logger = new Logger('Access');

/**
 * One line per finished response: method, route, status, duration and request id. Deliberately
 * nothing else: no IP, headers (X-Session-Token), query string or body. The route is the matched
 * pattern (`/api/sessions/:id/summary`), so ids and attacker-chosen paths never reach the logs.
 * Health probes are skipped (the Docker healthcheck would flood the log).
 */
export function accessLogMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.path.startsWith(HEALTH_PATH_PREFIX)) {
    next();
    return;
  }
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number((process.hrtime.bigint() - startedAt) / 1_000_000n);
    const route = (req.route as { path?: string } | undefined)?.path ?? UNMATCHED_ROUTE;
    const requestId = String(req.headers[REQUEST_ID_HEADER] ?? '');
    logger.log(`${req.method} ${route} ${res.statusCode} ${durationMs}ms requestId=${requestId}`);
  });
  next();
}

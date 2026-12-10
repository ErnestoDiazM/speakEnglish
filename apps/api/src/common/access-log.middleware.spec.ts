import { Logger } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { accessLogMiddleware } from './access-log.middleware';
import { REQUEST_ID_HEADER } from './request-id.middleware';

function run(path: string, route: { path: string } | undefined) {
  const req = {
    method: 'POST',
    path,
    originalUrl: `${path}?token=secret`,
    ip: '203.0.113.7',
    route,
    headers: { [REQUEST_ID_HEADER]: 'rid-1', 'x-session-token': 'tok-secret' },
  };
  const res = Object.assign(new EventEmitter(), { statusCode: 200 });
  const next = jest.fn();
  accessLogMiddleware(req as never, res as never, next);
  res.emit('finish');
  return next;
}

describe('accessLogMiddleware', () => {
  let log: jest.SpyInstance;

  beforeEach(() => {
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => log.mockRestore());

  it('logs method, route pattern, status, duration and request id only', () => {
    const next = run('/api/sessions/abc/summary', { path: '/api/sessions/:id/summary' });

    expect(next).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^POST \/api\/sessions\/:id\/summary 200 \d+ms requestId=rid-1$/),
    );
    const line = String(log.mock.calls[0]?.[0]);
    expect(line).not.toMatch(/secret|203\.0\.113\.7|token/);
  });

  it('does not echo the path of unmatched routes', () => {
    run('/api/<script>', undefined);

    expect(String(log.mock.calls[0]?.[0])).toContain('POST unmatched 200');
  });

  it('skips the health endpoints', () => {
    const next = run('/api/health', { path: '/api/health' });

    expect(next).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
  });
});

import { HttpException, Logger } from '@nestjs/common';
import type { DrainService } from '../common/drain.service';
import type { HealthRepository } from './health.repository';
import { HealthService, READINESS_TIMEOUT_MS } from './health.service';

function createService(ping: () => Promise<void>, isDraining = false) {
  const repository = { ping: jest.fn(ping) } as unknown as HealthRepository;
  const drain = { isDraining } as unknown as DrainService;
  return { service: new HealthService(repository, drain), repository };
}

async function statusOf(promise: Promise<unknown>): Promise<number | undefined> {
  try {
    await promise;
  } catch (error) {
    return error instanceof HttpException ? error.getStatus() : undefined;
  }
  return undefined;
}

describe('HealthService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('reports the current time and a non-negative uptime', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-02T03:04:05.000Z'));
    const { service } = createService(async () => undefined);

    const snapshot = service.check();

    expect(snapshot.checkedAt.toISOString()).toBe('2026-01-02T03:04:05.000Z');
    expect(snapshot.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('is ready when the database answers', async () => {
    const { service } = createService(async () => undefined);

    await expect(service.assertReady()).resolves.toBeUndefined();
  });

  it('answers 503 when the database fails', async () => {
    const { service } = createService(async () => {
      throw new Error('connection refused to postgres://u:secret@h/db');
    });

    await expect(statusOf(service.assertReady())).resolves.toBe(503);
  });

  it('never logs the driver message, which may contain the connection string', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { service } = createService(async () => {
      throw new Error('connection refused to postgres://u:secret@h/db');
    });

    await statusOf(service.assertReady());

    expect(warn).toHaveBeenCalledWith('readiness check failed: Error');
    warn.mockRestore();
  });

  it('answers 503 when the database does not answer within the timeout', async () => {
    jest.useFakeTimers();
    const { service } = createService(() => new Promise<void>(() => undefined));

    const status = statusOf(service.assertReady());
    await jest.advanceTimersByTimeAsync(READINESS_TIMEOUT_MS);

    await expect(status).resolves.toBe(503);
  });

  it('answers 503 without querying the database while draining', async () => {
    const { service, repository } = createService(async () => undefined, true);

    await expect(statusOf(service.assertReady())).resolves.toBe(503);
    expect(repository.ping).not.toHaveBeenCalled();
  });
});

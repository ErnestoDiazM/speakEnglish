import { HttpException } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { DRAIN_TIMEOUT_MS, DrainService } from './drain.service';

function createService() {
  const closeIdleConnections = jest.fn();
  const host = {
    httpAdapter: { getHttpServer: () => ({ closeIdleConnections }) },
  } as unknown as HttpAdapterHost;
  return { service: new DrainService(host), closeIdleConnections };
}

describe('DrainService', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shuts down at once when nothing is active and closes idle connections', async () => {
    const { service, closeIdleConnections } = createService();

    await service.beforeApplicationShutdown();

    expect(service.isDraining).toBe(true);
    expect(closeIdleConnections).toHaveBeenCalledTimes(1);
  });

  it('rejects new operations with 503 once draining', async () => {
    const { service } = createService();
    await service.beforeApplicationShutdown();

    let status: number | undefined;
    try {
      service.begin();
    } catch (error) {
      status = error instanceof HttpException ? error.getStatus() : undefined;
    }

    expect(status).toBe(503);
  });

  it('waits for the active operations before closing idle connections', async () => {
    const { service, closeIdleConnections } = createService();
    const endA = service.begin();
    const endB = service.begin();
    let finished = false;
    const shutdown = service.beforeApplicationShutdown().then(() => (finished = true));

    endA();
    endA(); // idempotent: must not count twice
    await Promise.resolve();
    expect(finished).toBe(false);
    endB();
    await shutdown;

    expect(finished).toBe(true);
    expect(closeIdleConnections).toHaveBeenCalledTimes(1);
  });

  it('gives up after the drain timeout', async () => {
    const { service, closeIdleConnections } = createService();
    service.begin(); // never ends
    const shutdown = service.beforeApplicationShutdown();

    await jest.advanceTimersByTimeAsync(DRAIN_TIMEOUT_MS);
    await shutdown;

    expect(closeIdleConnections).toHaveBeenCalledTimes(1);
  });
});

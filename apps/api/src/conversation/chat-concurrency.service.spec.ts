import { HttpException } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { DrainService } from '../common/drain.service';
import { ChatConcurrencyService } from './chat-concurrency.service';

function status(action: () => void): number | undefined {
  try {
    action();
  } catch (error) {
    return error instanceof HttpException ? error.getStatus() : undefined;
  }
  return undefined;
}

function newService(maxGlobal: number, drain = new DrainService({} as HttpAdapterHost)) {
  return new ChatConcurrencyService(maxGlobal, drain);
}

describe('ChatConcurrencyService', () => {
  it('allows only one in-flight chat per client', () => {
    const service = newService(10);
    const release = service.acquire('a');

    expect(status(() => service.acquire('a'))).toBe(429);
    expect(status(() => service.acquire('b'))).toBeUndefined();
    release();
    expect(status(() => service.acquire('a'))).toBeUndefined();
  });

  it('caps the global number of in-flight chats', () => {
    const service = newService(2);
    const releaseA = service.acquire('a');
    service.acquire('b');

    expect(status(() => service.acquire('c'))).toBe(429);
    releaseA();
    expect(status(() => service.acquire('c'))).toBeUndefined();
  });

  it('release is idempotent and does not free a slot taken afterwards', () => {
    const service = newService(10);
    const release = service.acquire('a');
    release();
    service.acquire('a');

    release(); // stale second call

    expect(status(() => service.acquire('a'))).toBe(429);
  });

  it('tracks held slots in the drain service and refuses new ones with 503 once draining', async () => {
    const drain = new DrainService({ httpAdapter: undefined } as unknown as HttpAdapterHost);
    const service = newService(10, drain);
    const release = service.acquire('a');
    const shutdown = drain.beforeApplicationShutdown();

    expect(status(() => service.acquire('b'))).toBe(503);
    release();
    await shutdown;
  });
});

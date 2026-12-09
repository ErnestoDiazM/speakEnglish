import { HttpException } from '@nestjs/common';
import { ChatConcurrencyService } from './chat-concurrency.service';

function status(action: () => void): number | undefined {
  try {
    action();
  } catch (error) {
    return error instanceof HttpException ? error.getStatus() : undefined;
  }
  return undefined;
}

describe('ChatConcurrencyService', () => {
  it('allows only one in-flight chat per client', () => {
    const service = new ChatConcurrencyService(10);
    const release = service.acquire('a');

    expect(status(() => service.acquire('a'))).toBe(429);
    expect(status(() => service.acquire('b'))).toBeUndefined();
    release();
    expect(status(() => service.acquire('a'))).toBeUndefined();
  });

  it('caps the global number of in-flight chats', () => {
    const service = new ChatConcurrencyService(2);
    const releaseA = service.acquire('a');
    service.acquire('b');

    expect(status(() => service.acquire('c'))).toBe(429);
    releaseA();
    expect(status(() => service.acquire('c'))).toBeUndefined();
  });

  it('release is idempotent and does not free a slot taken afterwards', () => {
    const service = new ChatConcurrencyService(10);
    const release = service.acquire('a');
    release();
    service.acquire('a');

    release(); // stale second call

    expect(status(() => service.acquire('a'))).toBe(429);
  });
});

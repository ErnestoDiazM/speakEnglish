import { type ExecutionContext, HttpException } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { EventEmitter } from 'node:events';
import { DrainService } from '../common/drain.service';
import { TranscribeConcurrencyGuard } from './transcribe-concurrency.guard';
import { TranscribeConcurrencyService } from './transcribe-concurrency.service';

function contextFor(ip: string, response: EventEmitter): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ ip }), getResponse: () => response }),
  } as unknown as ExecutionContext;
}

describe('TranscribeConcurrencyGuard', () => {
  let guard: TranscribeConcurrencyGuard;

  beforeEach(() => {
    guard = new TranscribeConcurrencyGuard(
      new TranscribeConcurrencyService(2, new DrainService({} as HttpAdapterHost)),
    );
  });

  it('holds the client slot until the response finishes', () => {
    const response = new EventEmitter();
    expect(guard.canActivate(contextFor('203.0.113.7', response))).toBe(true);

    expect(() => guard.canActivate(contextFor('203.0.113.7', new EventEmitter()))).toThrow(
      HttpException,
    );
    response.emit('finish');
    expect(guard.canActivate(contextFor('203.0.113.7', new EventEmitter()))).toBe(true);
  });

  it('frees the slot at once when the response was already closed', () => {
    const closed = Object.assign(new EventEmitter(), { destroyed: true });
    guard.canActivate(contextFor('203.0.113.7', closed));

    expect(guard.canActivate(contextFor('203.0.113.7', new EventEmitter()))).toBe(true);
  });

  it.each(['close', 'finish'])('frees the slot on response "%s" (error or disconnect)', (event) => {
    const response = new EventEmitter();
    guard.canActivate(contextFor('203.0.113.7', response));

    response.emit(event);

    expect(guard.canActivate(contextFor('203.0.113.7', new EventEmitter()))).toBe(true);
  });

  it('answers 429 once the global cap is reached and does not leak a slot for the refused one', () => {
    const first = new EventEmitter();
    guard.canActivate(contextFor('203.0.113.1', first));
    guard.canActivate(contextFor('203.0.113.2', new EventEmitter()));

    let status: number | undefined;
    try {
      guard.canActivate(contextFor('203.0.113.3', new EventEmitter()));
    } catch (error) {
      status = (error as HttpException).getStatus();
    }
    expect(status).toBe(429);

    first.emit('close');
    expect(guard.canActivate(contextFor('203.0.113.3', new EventEmitter()))).toBe(true);
  });
});

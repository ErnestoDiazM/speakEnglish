import type { CallHandler, ExecutionContext } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { EventEmitter } from 'node:events';
import { lastValueFrom, Subject } from 'rxjs';
import { DrainService } from '../common/drain.service';
import { TranscribeConcurrencyGuard } from './transcribe-concurrency.guard';
import { TranscribeConcurrencyService } from './transcribe-concurrency.service';
import { TranscribeSlotInterceptor } from './transcribe-slot.interceptor';

const IP = '203.0.113.7';

function contextFor(request: object, response: EventEmitter): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
  } as unknown as ExecutionContext;
}

describe('TranscribeSlotInterceptor with TranscribeConcurrencyGuard', () => {
  const interceptor = new TranscribeSlotInterceptor();
  let guard: TranscribeConcurrencyGuard;
  let request: { ip: string };
  let response: EventEmitter;

  const slotIsFree = (): boolean => {
    try {
      guard.canActivate(contextFor({ ip: IP }, new EventEmitter()));
      return true;
    } catch {
      return false;
    }
  };

  beforeEach(() => {
    guard = new TranscribeConcurrencyGuard(
      new TranscribeConcurrencyService(5, new DrainService({} as HttpAdapterHost)),
    );
    request = { ip: IP };
    response = new EventEmitter();
    guard.canActivate(contextFor(request, response));
  });

  it('keeps the slot after a disconnect while the handler is still running', async () => {
    const work = new Subject<string>();
    const result = lastValueFrom(
      interceptor.intercept(contextFor(request, response), { handle: () => work } as CallHandler),
    );

    response.emit('close'); // the client went away mid-call
    expect(slotIsFree()).toBe(false);

    work.next('done');
    work.complete();
    await result;
    expect(slotIsFree()).toBe(true);
  });

  it('releases the slot when the handler fails', async () => {
    const work = new Subject<string>();
    const result = lastValueFrom(
      interceptor.intercept(contextFor(request, response), { handle: () => work } as CallHandler),
    );

    work.error(new Error('provider down'));

    await expect(result).rejects.toThrow('provider down');
    expect(slotIsFree()).toBe(true);
  });

  it('frees the slot on response end when the handler never started', () => {
    response.emit('close');

    expect(slotIsFree()).toBe(true);
  });

  it('skips the handler when the response already ended before it started', async () => {
    response.emit('close');
    const handle = jest.fn();

    const observable = interceptor.intercept(contextFor(request, response), { handle });

    expect(handle).not.toHaveBeenCalled();
    await expect(lastValueFrom(observable, { defaultValue: 'none' })).resolves.toBe('none');
  });

  it('releases only once even if finish and close both fire after the handler ends', async () => {
    const work = new Subject<string>();
    const result = lastValueFrom(
      interceptor.intercept(contextFor(request, response), { handle: () => work } as CallHandler),
    );
    work.complete();
    await result.catch(() => undefined);
    // A second request from the same client takes the slot; late events must not free it.
    const nextRequest = { ip: IP };
    const nextResponse = new EventEmitter();
    guard.canActivate(contextFor(nextRequest, nextResponse));

    response.emit('close');
    response.emit('finish');

    expect(slotIsFree()).toBe(false);
  });
});

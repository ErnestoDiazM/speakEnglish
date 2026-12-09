import { EventEmitter } from 'node:events';
import type { TutorStreamEvent } from '@speak/shared';
import type { Response } from 'express';
import { writeTutorStream } from './tutor-sse.writer';

class FakeResponse extends EventEmitter {
  destroyed = false;
  writableEnded = false;
  status = jest.fn();
  setHeader = jest.fn();
  flushHeaders = jest.fn();
  write = jest.fn();
  end = jest.fn(() => {
    this.writableEnded = true;
  });
}

function fakeStream(next: () => Promise<IteratorResult<TutorStreamEvent, void>>) {
  return {
    next: jest.fn(next),
    return: jest.fn(() => Promise.resolve({ done: true as const, value: undefined })),
  } as unknown as AsyncGenerator<TutorStreamEvent, void, void> & {
    next: jest.Mock;
    return: jest.Mock;
  };
}

const delta = (text: string): IteratorResult<TutorStreamEvent, void> => ({
  done: false,
  value: { type: 'delta', text },
});

describe('writeTutorStream', () => {
  it('writes events and ends the response when the stream completes', async () => {
    const response = new FakeResponse();
    const queue = [delta('a'), { done: true as const, value: undefined }];
    const stream = fakeStream(() => Promise.resolve(queue.shift()!));

    await writeTutorStream(stream, response as unknown as Response);

    expect(response.write).toHaveBeenCalledWith('event: delta\ndata: {"text":"a"}\n\n');
    expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache, no-transform');
    expect(response.setHeader).not.toHaveBeenCalledWith('Connection', expect.anything());
    expect(response.end).toHaveBeenCalledTimes(1);
  });

  it('stops the generator and writes nothing more when the client closes mid-stream', async () => {
    const response = new FakeResponse();
    let calls = 0;
    const stream = fakeStream(() => {
      calls += 1;
      if (calls === 2) response.emit('close'); // client leaves while the 2nd pull is pending
      return Promise.resolve(delta(`d${calls}`));
    });

    await writeTutorStream(stream, response as unknown as Response);

    expect(stream.return).toHaveBeenCalledTimes(1);
    expect(response.write).toHaveBeenCalledTimes(1);
    expect(response.end).toHaveBeenCalledTimes(1);
  });

  it('does not open the SSE stream when the client leaves before the first event', async () => {
    const response = new FakeResponse();
    const stream = fakeStream(() => {
      response.emit('close');
      return Promise.resolve(delta('late'));
    });

    await writeTutorStream(stream, response as unknown as Response);

    expect(stream.return).toHaveBeenCalledTimes(1);
    expect(response.setHeader).not.toHaveBeenCalled();
    expect(response.flushHeaders).not.toHaveBeenCalled();
    expect(response.write).not.toHaveBeenCalled();
  });

  it('never starts the stream when the response is already destroyed', async () => {
    const response = new FakeResponse();
    response.destroyed = true;
    const stream = fakeStream(() => Promise.resolve(delta('x')));

    await writeTutorStream(stream, response as unknown as Response);

    expect(stream.next).not.toHaveBeenCalled();
    expect(stream.return).toHaveBeenCalledTimes(1);
    expect(response.write).not.toHaveBeenCalled();
  });

  it('turns a failure after the first event into a generic error event', async () => {
    const response = new FakeResponse();
    const steps = [() => Promise.resolve(delta('a')), () => Promise.reject(new Error('secret'))];
    const stream = fakeStream(() => steps.shift()!());

    await writeTutorStream(stream, response as unknown as Response);

    const written = response.write.mock.calls.map(([chunk]) => String(chunk)).join('');
    expect(written).toContain('event: error');
    expect(written).not.toContain('secret');
    expect(response.end).toHaveBeenCalledTimes(1);
  });
});

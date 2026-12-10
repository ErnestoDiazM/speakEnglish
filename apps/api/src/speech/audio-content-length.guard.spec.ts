import { type ExecutionContext, HttpException } from '@nestjs/common';
import { AudioContentLengthGuard } from './audio-content-length.guard';
import { MAX_AUDIO_BYTES, MULTIPART_OVERHEAD_BYTES } from './speech.constants';

function contextWith(headers: Record<string, string | undefined>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

function statusOf(headers: Record<string, string | undefined>): number | boolean {
  try {
    return new AudioContentLengthGuard().canActivate(contextWith(headers));
  } catch (error) {
    return (error as HttpException).getStatus();
  }
}

describe('AudioContentLengthGuard', () => {
  const limit = MAX_AUDIO_BYTES + MULTIPART_OVERHEAD_BYTES;

  it.each(['1', String(MAX_AUDIO_BYTES), String(limit)])(
    'lets Content-Length %s through',
    (value) => {
      expect(statusOf({ 'content-length': value })).toBe(true);
    },
  );

  it.each([
    ['above the limit', String(limit + 1)],
    ['not numeric', 'abc'],
    ['negative', '-5'],
    ['decimal', '10.5'],
    ['empty', ''],
    ['hex', '0x10'],
  ])('answers 413 when Content-Length is %s', (_name, value) => {
    expect(statusOf({ 'content-length': value })).toBe(413);
  });

  it('answers 413 when Content-Length is missing', () => {
    expect(statusOf({})).toBe(413);
  });
});

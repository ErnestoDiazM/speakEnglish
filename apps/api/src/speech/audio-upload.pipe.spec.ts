import { BadRequestException, HttpException } from '@nestjs/common';
import {
  audioBytes,
  ebmlBytes,
  mp4BytesWithBrand,
  mpegFrameBytes,
} from '../../test/audio-fixtures';
import { type AudioFormat } from './audio-format';
import { AudioUploadPipe, type UploadedFileLike } from './audio-upload.pipe';

function file(buffer: Buffer, mimetype: string): UploadedFileLike {
  return { buffer, mimetype, size: buffer.length };
}

function failure(action: () => unknown): { status: number; code?: string } | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof HttpException) {
      return { status: error.getStatus(), code: (error as { code?: string }).code };
    }
  }
  return undefined;
}

const UNSUPPORTED = { status: 415, code: 'UNSUPPORTED_AUDIO' };

describe('AudioUploadPipe', () => {
  const pipe = new AudioUploadPipe();

  const valid: [AudioFormat, string][] = [
    ['webm', 'audio/webm'],
    ['webm', 'audio/webm;codecs=opus'],
    ['ogg', 'audio/ogg; codecs=opus'],
    ['mp4', 'audio/mp4'],
    ['mpeg', 'audio/mpeg'],
    ['wav', 'audio/wav'],
  ];

  it.each(valid)('accepts %s bytes declared as %s', (format, mimetype) => {
    const buffer = audioBytes(format);

    expect(pipe.transform(file(buffer, mimetype))).toEqual({ buffer, format });
  });

  it('accepts an MPEG frame sync without ID3 tag', () => {
    const buffer = mpegFrameBytes();

    expect(pipe.transform(file(buffer, 'audio/mpeg')).format).toBe('mpeg');
  });

  it.each(['M4A ', 'isom', 'mp42', 'iso5', 'dash', 'mp41'])(
    'accepts the mp4 brand "%s"',
    (brand) => {
      expect(pipe.transform(file(mp4BytesWithBrand(brand), 'audio/mp4')).format).toBe('mp4');
    },
  );

  it.each(['qt  ', '3gp4', 'heic', 'XXXX'])('refuses the mp4 brand "%s"', (brand) => {
    expect(failure(() => pipe.transform(file(mp4BytesWithBrand(brand), 'audio/mp4')))).toEqual(
      UNSUPPORTED,
    );
  });

  it('refuses a Matroska file (EBML DocType other than webm)', () => {
    expect(failure(() => pipe.transform(file(ebmlBytes('matroska'), 'audio/webm')))).toEqual(
      UNSUPPORTED,
    );
  });

  it('refuses an EBML magic without any DocType', () => {
    const bare = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80, ...Array<number>(60).fill(0)]);

    expect(failure(() => pipe.transform(file(bare, 'audio/webm')))).toEqual(UNSUPPORTED);
  });

  it('refuses a webm DocType that sits beyond the first 64 bytes', () => {
    const late = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0xa0]),
      Buffer.alloc(70),
      ebmlBytes('webm').subarray(5),
    ]);

    expect(failure(() => pipe.transform(file(late, 'audio/webm')))).toEqual(UNSUPPORTED);
  });

  it('is case-insensitive with the MIME type', () => {
    expect(pipe.transform(file(audioBytes('webm'), 'Audio/WebM')).format).toBe('webm');
  });

  it.each([
    ['webm', 'audio/ogg'],
    ['ogg', 'audio/webm'],
    ['mp4', 'audio/wav'],
    ['wav', 'audio/mpeg'],
    ['mpeg', 'audio/mp4'],
  ] as [AudioFormat, string][])('refuses %s bytes declared as %s', (format, mimetype) => {
    expect(failure(() => pipe.transform(file(audioBytes(format), mimetype)))).toEqual(UNSUPPORTED);
  });

  it('refuses a RIFF file that is not WAVE', () => {
    const riff = Buffer.concat([Buffer.from('RIFFxxxxAVI '), Buffer.alloc(16)]);

    expect(failure(() => pipe.transform(file(riff, 'audio/wav')))).toEqual(UNSUPPORTED);
  });

  it.each(['video/webm', 'application/octet-stream', 'text/plain', ''])(
    'refuses the MIME type "%s" even with valid bytes',
    (mimetype) => {
      expect(failure(() => pipe.transform(file(audioBytes('webm'), mimetype)))).toEqual(
        UNSUPPORTED,
      );
    },
  );

  it('refuses bytes that carry no known signature', () => {
    const text = Buffer.from('<html>not audio at all</html>');

    expect(failure(() => pipe.transform(file(text, 'audio/webm')))).toEqual(UNSUPPORTED);
  });

  it('refuses an empty file', () => {
    expect(failure(() => pipe.transform(file(Buffer.alloc(0), 'audio/webm')))).toEqual(UNSUPPORTED);
  });

  it('answers 400 when there is no file', () => {
    expect(() => pipe.transform(undefined)).toThrow(BadRequestException);
  });
});

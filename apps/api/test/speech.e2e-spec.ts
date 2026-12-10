// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.TRANSCRIBE_RATE_LIMIT_PER_HOUR = '1000';

import { HttpStatus } from '@nestjs/common';
import net, { type AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { CodedHttpException } from '../src/common/coded-http.exception';
import { RetryAfterHttpException } from '../src/common/retry-after-http.exception';
import { AllProvidersExhaustedError } from '../src/llm/llm.errors';
import type { AudioUpload } from '../src/speech/speech.types';
import { audioBytes } from './audio-fixtures';
import { createSpeechApp, type Transcribe } from './speech-test-utils';

const OK: Transcribe = async () => ({ text: 'Hello there', durationSeconds: 2.5 });

const CRLF = String.fromCharCode(13, 10);

describe('POST /api/transcribe (e2e)', () => {
  const transcribe: { current: Transcribe } = { current: OK };
  let app: NestExpressApplication;

  const post = () => request(app.getHttpServer()).post('/api/transcribe');
  const webm = { filename: 'clip.webm', contentType: 'audio/webm;codecs=opus' };

  /**
   * Sends a hand-written HTTP request over a raw socket: supertest always sets Content-Length and
   * http.request is patched by nock.
   */
  async function rawPost(
    headers: Record<string, string>,
  ): Promise<{ status: number; body: string }> {
    const server = app.getHttpServer() as Server;
    if (!server.listening) {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    }
    const { port } = server.address() as AddressInfo;
    const head = Object.entries({ Host: 'localhost', Connection: 'close', ...headers })
      .map(([name, value]) => `${name}: ${value}`)
      .join(CRLF);
    const body =
      headers['Transfer-Encoding'] === 'chunked' ? ['5', '--x--', '0', '', ''].join(CRLF) : '--x--';
    return new Promise((resolve, reject) => {
      let raw = '';
      const separator = CRLF + CRLF;
      const finish = (): void => {
        socket.destroy();
        resolve({
          status: Number(raw.split(' ')[1] ?? 0),
          body: raw.slice(raw.indexOf(separator) + separator.length),
        });
      };
      const socket = net.connect(port, '127.0.0.1', () => {
        socket.write(`POST /api/transcribe HTTP/1.1${CRLF}${head}${CRLF}${CRLF}${body}`);
      });
      socket.on('data', (chunk: Buffer) => {
        raw += chunk.toString();
        // The server may keep the socket open: stop at the end of the JSON answer.
        if (raw.includes(separator) && raw.trimEnd().endsWith('}')) finish();
      });
      socket.on('error', reject);
      socket.on('close', finish);
    });
  }

  beforeAll(async () => {
    app = await createSpeechApp(transcribe);
  });

  beforeEach(() => {
    transcribe.current = OK;
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 200 with the transcription DTO and hands the validated audio to the service', async () => {
    let received: AudioUpload | undefined;
    transcribe.current = async (audio) => {
      received = audio;
      return { text: 'Hello there', durationSeconds: 2.5 };
    };

    const res = await post().attach('audio', audioBytes('webm'), webm).expect(200);

    expect(res.body).toEqual({ text: 'Hello there', durationSeconds: 2.5 });
    expect(received?.format).toBe('webm');
    expect(received?.buffer.equals(audioBytes('webm'))).toBe(true);
  });

  it('serializes a missing duration as null', async () => {
    transcribe.current = async () => ({ text: 'Hi', durationSeconds: null });

    const res = await post().attach('audio', audioBytes('webm'), webm).expect(200);

    expect(res.body).toEqual({ text: 'Hi', durationSeconds: null });
  });

  it('answers 415 UNSUPPORTED_AUDIO when the bytes do not match the declared MIME type', async () => {
    const res = await post()
      .attach('audio', audioBytes('wav'), { filename: 'a.webm', contentType: 'audio/webm' })
      .expect(415);

    expect(res.body).toMatchObject({ statusCode: 415, code: 'UNSUPPORTED_AUDIO' });
    expect(typeof res.body.requestId).toBe('string');
  });

  it('answers 415 for a disallowed MIME type and for non-audio bytes', async () => {
    await post()
      .attach('audio', audioBytes('webm'), {
        filename: 'a.bin',
        contentType: 'application/octet-stream',
      })
      .expect(415);
    await post()
      .attach('audio', Buffer.from('<html></html>'), {
        filename: 'a.webm',
        contentType: 'audio/webm',
      })
      .expect(415);
  });

  it('answers 415 for an empty file', async () => {
    await post().attach('audio', Buffer.alloc(0), webm).expect(415);
  });

  it('answers 413 PAYLOAD_TOO_LARGE in the common format above 300 KB', async () => {
    const big = Buffer.concat([audioBytes('webm'), Buffer.alloc(300 * 1024)]);

    const res = await post().attach('audio', big, webm).expect(413);

    expect(res.body).toMatchObject({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
    expect(typeof res.body.requestId).toBe('string');
  });

  it('accepts a file of exactly 300 KB', async () => {
    const edge = Buffer.concat([
      audioBytes('webm'),
      Buffer.alloc(300 * 1024 - audioBytes('webm').length),
    ]);

    await post().attach('audio', edge, webm).expect(200);
  });

  it('answers 413 from the guard for a body above the limit plus multipart overhead', async () => {
    transcribe.current = jest.fn(OK);
    const huge = Buffer.concat([audioBytes('webm'), Buffer.alloc(600 * 1024)]);

    // The guard may close the socket before the 600 KB finish uploading: either the 413 arrives or
    // the connection is cut (ECONNRESET/EPIPE). Both mean the body never reached the service.
    const outcome = await post()
      .attach('audio', huge, webm)
      .ok(() => true)
      .then(
        (res) => res,
        (error: NodeJS.ErrnoException) => error,
      );

    if ('status' in outcome) {
      expect(outcome.status).toBe(413);
      expect(outcome.body).toMatchObject({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
    } else {
      expect(['ECONNRESET', 'EPIPE']).toContain(outcome.code);
    }
    expect(transcribe.current).not.toHaveBeenCalled();
  });

  it('answers 413 when the upload has no Content-Length (chunked)', async () => {
    const res = await rawPost({
      'Content-Type': 'multipart/form-data; boundary=x',
      'Transfer-Encoding': 'chunked',
    });

    expect(res.status).toBe(413);
    expect(JSON.parse(res.body)).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });

  it('does not keep the concurrency slot after a refused upload', async () => {
    await post().attach('audio', audioBytes('wav'), webm).expect(415);
    const refused = await rawPost({
      'Content-Type': 'multipart/form-data; boundary=x',
      'Transfer-Encoding': 'chunked',
    });
    expect(refused.status).toBe(413);

    await post().attach('audio', audioBytes('webm'), webm).expect(200);
  });

  it('passes the normalized client key to the service', async () => {
    let received = '';
    transcribe.current = async (_audio, clientKey) => {
      received = clientKey;
      return { text: 'Hi', durationSeconds: 1 };
    };

    await post().attach('audio', audioBytes('webm'), webm).expect(200);

    expect(received).toBe('127.0.0.1');
  });

  it('answers 429 CLIENT_DAILY_LIMIT with Retry-After when the service reports the client cap', async () => {
    transcribe.current = async () => {
      throw new RetryAfterHttpException(
        HttpStatus.TOO_MANY_REQUESTS,
        'CLIENT_DAILY_LIMIT',
        'x',
        77,
      );
    };

    const res = await post().attach('audio', audioBytes('webm'), webm).expect(429);

    expect(res.headers['retry-after']).toBe('77');
    expect(res.body).toMatchObject({ statusCode: 429, code: 'CLIENT_DAILY_LIMIT' });
  });

  it('answers 400 without a file', async () => {
    const res = await post().expect(400);

    expect(res.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
  });

  it('answers 400 when the file comes in another field', async () => {
    const res = await post().attach('file', audioBytes('webm'), webm).expect(400);

    expect(res.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
  });

  it('answers 400 when the form carries an extra field', async () => {
    const res = await post()
      .field('note', 'hi')
      .attach('audio', audioBytes('webm'), webm)
      .expect(400);

    expect(res.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
  });

  it('answers 400 with a second file', async () => {
    await post()
      .attach('audio', audioBytes('webm'), webm)
      .attach('audio', audioBytes('webm'), webm)
      .expect(400);
  });

  it('keeps the code of a 422 raised by the service', async () => {
    transcribe.current = async () => {
      throw new CodedHttpException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'NO_SPEECH_DETECTED',
        'silence',
      );
    };

    const res = await post().attach('audio', audioBytes('webm'), webm).expect(422);

    expect(res.body).toMatchObject({ statusCode: 422, code: 'NO_SPEECH_DETECTED' });
  });

  it('answers 429 QUOTA_EXHAUSTED with Retry-After when the providers are exhausted', async () => {
    transcribe.current = async () => {
      throw new AllProvidersExhaustedError(42);
    };

    const res = await post().attach('audio', audioBytes('webm'), webm).expect(429);

    expect(res.headers['retry-after']).toBe('42');
    expect(res.body).toMatchObject({ statusCode: 429, code: 'QUOTA_EXHAUSTED' });
  });

  it('keeps the client slot after a disconnect until the provider call settles', async () => {
    let finish: () => void = () => undefined;
    let started: () => void = () => undefined;
    const running = new Promise<void>((resolve) => (started = resolve));
    transcribe.current = () =>
      new Promise((resolve) => {
        started();
        finish = () => resolve({ text: 'Slow', durationSeconds: 1 });
      });

    const first = post().attach('audio', audioBytes('webm'), webm);
    first.then(
      () => undefined,
      () => undefined,
    );
    await running;
    first.abort();
    await new Promise((resolve) => setTimeout(resolve, 100));

    transcribe.current = OK;
    await post().attach('audio', audioBytes('webm'), webm).expect(429);
    finish();
    await new Promise((resolve) => setTimeout(resolve, 50));
    await post().attach('audio', audioBytes('webm'), webm).expect(200);
  });

  it('allows one transcription at a time per client', async () => {
    let finish: () => void = () => undefined;
    let started: () => void = () => undefined;
    const running = new Promise<void>((resolve) => (started = resolve));
    transcribe.current = () =>
      new Promise((resolve) => {
        started();
        finish = () => resolve({ text: 'Slow', durationSeconds: 1 });
      });

    const first = post()
      .attach('audio', audioBytes('webm'), webm)
      .then((res) => res);
    await running;
    const second = await post().attach('audio', audioBytes('webm'), webm).expect(429);
    finish();

    expect(second.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
    expect((await first).status).toBe(200);
  });
});

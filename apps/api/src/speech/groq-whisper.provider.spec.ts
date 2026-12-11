import nock from 'nock';
import { audioBytes } from '../../test/audio-fixtures';
import {
  ProviderRateLimitedError,
  ProviderRejectedInputError,
  ProviderUnavailableError,
} from '../llm/llm.errors';
import { GroqWhisperProvider } from './groq-whisper.provider';

const REQUEST = {
  model: 'whisper-large-v3-turbo',
  audio: { buffer: audioBytes('webm'), format: 'webm' as const },
};

/** nock hands over binary (non UTF-8) bodies as a hex string. */
function decodeHexBody(raw: string): string {
  return /^(?:[0-9a-f]{2})+$/.test(raw) ? Buffer.from(raw, 'hex').toString('latin1') : raw;
}

describe('GroqWhisperProvider', () => {
  const provider = new GroqWhisperProvider({
    baseURL: 'http://stt.test/openai/v1',
    apiKey: 'test-key-not-real',
    timeoutMs: 2000,
  });

  afterEach(() => {
    nock.cleanAll();
  });

  it('posts multipart audio with model, language and verbose_json and maps the answer', async () => {
    let body = '';
    // reqheaders only matches a multipart Content-Type carrying a boundary.
    nock('http://stt.test', {
      reqheaders: {
        authorization: 'Bearer test-key-not-real',
        'content-type': /^multipart\/form-data; boundary=/,
      },
    })
      .post('/openai/v1/audio/transcriptions', (raw: unknown) => {
        body = Buffer.isBuffer(raw) ? raw.toString('latin1') : decodeHexBody(String(raw));
        return true;
      })
      .reply(200, { text: ' Hello there ', duration: 2.4 });

    const result = await provider.transcribe(REQUEST);

    expect(result).toEqual({ text: ' Hello there ', durationSeconds: 2.4 });
    expect(body).toContain('name="model"');
    expect(body).toContain('whisper-large-v3-turbo');
    expect(body).toMatch(/name="language"\r\n\r\nen/);
    expect(body).toMatch(/name="response_format"\r\n\r\nverbose_json/);
    expect(body).toMatch(/name="temperature"\r\n\r\n0/);
    expect(body).toMatch(/name="file"; filename="audio\.webm"/);
    expect(body).toContain('Content-Type: audio/webm');
  });

  it('drops segments Whisper flags as no speech (hallucinations on silence)', async () => {
    nock('http://stt.test')
      .post('/openai/v1/audio/transcriptions')
      .reply(200, {
        text: ' Thank you.',
        duration: 3,
        segments: [{ text: ' Thank you.', no_speech_prob: 0.92 }],
      });

    expect(await provider.transcribe(REQUEST)).toEqual({ text: '', durationSeconds: 3 });
  });

  it('keeps the segments with speech', async () => {
    nock('http://stt.test')
      .post('/openai/v1/audio/transcriptions')
      .reply(200, {
        text: ' I like football. Thank you.',
        duration: 4,
        segments: [
          { text: ' I like football.', no_speech_prob: 0.02 },
          { text: ' Thank you.', no_speech_prob: 0.85 },
        ],
      });

    expect((await provider.transcribe(REQUEST)).text).toBe(' I like football.');
  });

  it('omits the duration when the provider does not report it', async () => {
    nock('http://stt.test').post('/openai/v1/audio/transcriptions').reply(200, { text: 'Hi' });

    expect(await provider.transcribe(REQUEST)).toEqual({ text: 'Hi' });
  });

  it('maps 429 with Retry-After to ProviderRateLimitedError', async () => {
    nock('http://stt.test')
      .post('/openai/v1/audio/transcriptions')
      .reply(429, { error: { message: 'rate limit' } }, { 'retry-after': '42' });

    const error: unknown = await provider.transcribe(REQUEST).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ProviderRateLimitedError);
    expect((error as ProviderRateLimitedError).retryAfter).toBe(42);
  });

  it('maps 5xx to ProviderUnavailableError without retrying', async () => {
    const scope = nock('http://stt.test')
      .post('/openai/v1/audio/transcriptions')
      .once()
      .reply(503, { error: { message: 'down' } });

    await expect(provider.transcribe(REQUEST)).rejects.toBeInstanceOf(ProviderUnavailableError);
    expect(scope.isDone()).toBe(true);
  });

  it.each([400, 413, 415, 422])('maps %s to ProviderRejectedInputError', async (status) => {
    nock('http://stt.test')
      .post('/openai/v1/audio/transcriptions')
      .reply(status, { error: { message: 'bad file' } });

    const error: unknown = await provider.transcribe(REQUEST).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ProviderRejectedInputError);
    expect((error as ProviderRejectedInputError).status).toBe(status);
  });

  it.each([401, 403, 404])(
    'maps %s (not about the audio) to ProviderUnavailableError',
    async (status) => {
      nock('http://stt.test')
        .post('/openai/v1/audio/transcriptions')
        .reply(status, { error: { message: 'nope' } });

      await expect(provider.transcribe(REQUEST)).rejects.toBeInstanceOf(ProviderUnavailableError);
    },
  );

  it('maps network failures to ProviderUnavailableError', async () => {
    nock('http://stt.test')
      .post('/openai/v1/audio/transcriptions')
      .replyWithError('socket hang up');

    await expect(provider.transcribe(REQUEST)).rejects.toBeInstanceOf(ProviderUnavailableError);
  });
});

import { describe, expect, it } from 'vitest';
import { transcribeAudio } from './transcribe';
import { jsonResponse, mockFetch } from './test-helpers';

const audio = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm;codecs=opus' });

describe('transcribeAudio', () => {
  it('sube el audio como multipart en el campo `audio` y devuelve el texto', async () => {
    const { fetch, calls } = mockFetch(
      jsonResponse({ text: '  Hello there ', durationSeconds: 2.4 }),
    );
    const result = await transcribeAudio(audio, undefined, { fetch, baseUrl: 'http://api' });
    expect(result).toEqual({ text: 'Hello there', durationSeconds: 2.4 });
    expect(calls[0]?.url).toBe('http://api/api/transcribe');
    const body = calls[0]?.init.body as FormData;
    const file = body.get('audio') as File;
    expect(file.name).toBe('audio.webm');
    expect(file.size).toBe(3);
    expect(calls[0]?.init.headers).toBeUndefined(); // el navegador pone el boundary
  });

  it('elige la extension por el tipo grabado', async () => {
    const { fetch, calls } = mockFetch(jsonResponse({ text: 'x', durationSeconds: null }));
    await transcribeAudio(new Blob(['a'], { type: 'audio/mp4' }), undefined, { fetch });
    expect(((calls[0]?.init.body as FormData).get('audio') as File).name).toBe('audio.mp4');
  });

  it.each([
    [429, 'QUOTA_EXHAUSTED'],
    [422, 'NO_SPEECH_DETECTED'],
    [422, 'AUDIO_TOO_LONG'],
    [413, 'PAYLOAD_TOO_LARGE'],
  ])('traduce el error %i %s a ApiError', async (status, code) => {
    const { fetch } = mockFetch(jsonResponse({ code, message: 'x' }, { status }));
    await expect(transcribeAudio(audio, undefined, { fetch })).rejects.toMatchObject({
      status,
      code,
    });
  });

  it('una respuesta sin texto es invalida', async () => {
    const { fetch } = mockFetch(jsonResponse({ text: '  ', durationSeconds: null }));
    await expect(transcribeAudio(audio, undefined, { fetch })).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
});

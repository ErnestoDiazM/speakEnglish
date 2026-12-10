import type { TranscriptionResponse } from '@speak/shared';
import { ApiError } from './errors';
import { apiRequest, type ApiDeps } from './http';

function extensionFor(mimeType: string): string {
  const essence = mimeType.split(';')[0]?.trim().toLowerCase();
  if (essence === 'audio/ogg') return 'ogg';
  if (essence === 'audio/mp4') return 'mp4';
  return 'webm';
}

/** POST /api/transcribe (multipart, campo `audio`). El audio solo se usa para esta peticion. */
export async function transcribeAudio(
  audio: Blob,
  signal?: AbortSignal,
  deps?: ApiDeps,
): Promise<TranscriptionResponse> {
  const form = new FormData();
  form.append('audio', audio, `audio.${extensionFor(audio.type)}`);
  const response = await apiRequest(
    '/api/transcribe',
    { method: 'POST', body: form, signal },
    deps,
  );

  const body: unknown = await response.json().catch(() => null);
  const { text, durationSeconds } = (body ?? {}) as Partial<TranscriptionResponse>;
  if (typeof text !== 'string' || text.trim() === '') {
    throw new ApiError(502, 'INVALID_RESPONSE');
  }
  return {
    text: text.trim(),
    durationSeconds: typeof durationSeconds === 'number' ? durationSeconds : null,
  };
}

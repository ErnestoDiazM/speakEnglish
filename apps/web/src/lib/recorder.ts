/** Formatos que el servidor acepta (webm, ogg, mp4), en orden de preferencia. */
const RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/ogg;codecs=opus',
  'audio/mp4',
] as const;

/** Tasa baja: 30 s ~ 120 KB, muy por debajo del limite de 300 KB del servidor. */
export const AUDIO_BITS_PER_SECOND = 32_000;
export const MAX_RECORD_SECONDS = 30;

export function pickMimeType(isSupported: (mimeType: string) => boolean): string | undefined {
  return RECORDER_MIME_CANDIDATES.find((mimeType) => isSupported(mimeType));
}

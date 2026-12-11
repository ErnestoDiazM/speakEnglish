/** Formatos que el servidor acepta (webm, ogg, mp4), en orden de preferencia. */
const RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/ogg;codecs=opus',
  'audio/mp4',
] as const;

/** Tasa baja: 30 s ~ 120 KB, muy por debajo del limite de 300 KB del servidor. */
export const AUDIO_BITS_PER_SECOND = 32_000;
export const MAX_RECORD_SECONDS = 30;

/**
 * Volumen (RMS, 0-1) bajo el cual la grabacion se considera silencio. Un microfono silenciado da
 * ceros exactos; el ruido de una sala ronda 0.001-0.005 y una voz normal pasa de 0.02.
 */
export const SILENCE_RMS = 0.008;

/** RMS de una ventana de muestras (-1..1). */
export function rms(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i]! * samples[i]!;
  return Math.sqrt(sum / samples.length);
}

/** Silencio si el pico de volumen nunca supero el umbral. `null` = no se pudo medir: se envia. */
export const isSilent = (peakRms: number | null): boolean =>
  peakRms !== null && peakRms < SILENCE_RMS;

export function pickMimeType(isSupported: (mimeType: string) => boolean): string | undefined {
  return RECORDER_MIME_CANDIDATES.find((mimeType) => isSupported(mimeType));
}

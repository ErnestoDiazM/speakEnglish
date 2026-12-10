import type { AudioUpload } from './speech.types';

/** Canonical WAV: 12-byte RIFF header, then a 'fmt ' chunk whose byte rate sits at offset 28. */
const WAV_BYTE_RATE_OFFSET = 28;
const WAV_FMT_CHUNK_OFFSET = 12;
const WAV_HEADER_BYTES = 44;

/**
 * Exact duration in seconds for a canonical PCM WAV (payload bytes / byte rate), or undefined for
 * any other format: webm/ogg/mp4/mp3 are compressed with a variable bitrate, so their length
 * cannot be known without parsing the container. The payload is taken as the file minus the
 * 44-byte header instead of trusting the header's data size (streamed WAVs leave it at 0).
 */
export function estimateAudioSeconds({ buffer, format }: AudioUpload): number | undefined {
  if (format !== 'wav' || buffer.length < WAV_HEADER_BYTES) {
    return undefined;
  }
  if (buffer.toString('ascii', WAV_FMT_CHUNK_OFFSET, WAV_FMT_CHUNK_OFFSET + 4) !== 'fmt ') {
    return undefined;
  }
  const byteRate = buffer.readUInt32LE(WAV_BYTE_RATE_OFFSET);
  return byteRate > 0 ? (buffer.length - WAV_HEADER_BYTES) / byteRate : undefined;
}

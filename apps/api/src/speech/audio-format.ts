export type AudioFormat = 'webm' | 'ogg' | 'mp4' | 'mpeg' | 'wav';

interface AudioFormatInfo {
  mimeType: string;
  extension: string;
  /** True when the file starts with this format's signature. */
  matches: (bytes: Uint8Array) => boolean;
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0));

/** Where the EBML header's DocType must appear (it is one of its first elements). */
const EBML_SEARCH_WINDOW_BYTES = 64;
const EBML_DOCTYPE_ID = [0x42, 0x82];
const DOCTYPE_WEBM = [0x84, ...ascii('webm')]; // 1-byte length (4) + 'webm'

/** True when the EBML header declares DocType 'webm' (Matroska files say 'matroska'). */
function hasWebmDocType(bytes: Uint8Array): boolean {
  const lastStart = EBML_SEARCH_WINDOW_BYTES - EBML_DOCTYPE_ID.length - DOCTYPE_WEBM.length;
  for (let start = 4; start <= lastStart; start++) {
    if (
      startsWith(bytes, EBML_DOCTYPE_ID, start) &&
      startsWith(bytes, DOCTYPE_WEBM, start + EBML_DOCTYPE_ID.length)
    ) {
      return true;
    }
  }
  return false;
}

/** ISO base media brands accepted for audio (M4A and common MP4 families). */
const MP4_BRANDS = ['M4A ', 'isom', 'mp42', 'iso5', 'dash', 'mp41'].map(ascii);

export const AUDIO_FORMATS: Readonly<Record<AudioFormat, AudioFormatInfo>> = {
  // EBML header (shared with Matroska) whose DocType must be 'webm'.
  webm: {
    mimeType: 'audio/webm',
    extension: 'webm',
    matches: (b) => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]) && hasWebmDocType(b),
  },
  ogg: { mimeType: 'audio/ogg', extension: 'ogg', matches: (b) => startsWith(b, ascii('OggS')) },
  // ISO base media: 4-byte box size, 'ftyp', then a major brand from MP4_BRANDS.
  mp4: {
    mimeType: 'audio/mp4',
    extension: 'mp4',
    matches: (b) =>
      startsWith(b, ascii('ftyp'), 4) && MP4_BRANDS.some((brand) => startsWith(b, brand, 8)),
  },
  mpeg: {
    mimeType: 'audio/mpeg',
    extension: 'mp3',
    // ID3 tag, or an MPEG frame sync (11 set bits: 0xFF then 0xEx/0xFx).
    matches: (b) => startsWith(b, ascii('ID3')) || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0),
  },
  wav: {
    mimeType: 'audio/wav',
    extension: 'wav',
    matches: (b) => startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WAVE'), 8),
  },
};

const FORMATS = Object.keys(AUDIO_FORMATS) as AudioFormat[];

/** Audio format named by a Content-Type (parameters such as `;codecs=opus` ignored), or null. */
export function formatFromMimeType(mimeType: string): AudioFormat | null {
  const essence = (mimeType.split(';')[0] ?? '').trim().toLowerCase();
  return FORMATS.find((format) => AUDIO_FORMATS[format].mimeType === essence) ?? null;
}

/** Audio format identified by the file's first bytes, or null. The declared MIME is not trusted. */
export function detectAudioFormat(bytes: Uint8Array): AudioFormat | null {
  return FORMATS.find((format) => AUDIO_FORMATS[format].matches(bytes)) ?? null;
}

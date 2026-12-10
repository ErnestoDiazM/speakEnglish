import type { AudioFormat } from '../src/speech/audio-format';

const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0));
const PADDING = Array<number>(32).fill(0);

/** EBML header: magic, size, EBMLVersion element, then the DocType element. */
function ebmlHeader(docType: string): number[] {
  return [
    0x1a,
    0x45,
    0xdf,
    0xa3,
    0x9f,
    0x42,
    0x86,
    0x81,
    0x01,
    0x42,
    0x82,
    0x80 | docType.length,
    ...ascii(docType),
  ];
}

/** ISO base media header: 4-byte box size, 'ftyp', major brand. */
function mp4Header(brand: string): number[] {
  return [0, 0, 0, 0x18, ...ascii('ftyp'), ...ascii(brand)];
}

/** Smallest byte sequences that carry each format's signature. No real audio is stored in the repo. */
const HEADERS: Readonly<Record<AudioFormat, number[]>> = {
  webm: ebmlHeader('webm'),
  ogg: ascii('OggS'),
  mp4: mp4Header('isom'),
  mpeg: [...ascii('ID3'), 4, 0],
  wav: [...ascii('RIFF'), 0x24, 0, 0, 0, ...ascii('WAVE')],
};

export function audioBytes(format: AudioFormat): Buffer {
  return Buffer.from([...HEADERS[format], ...PADDING]);
}

/** MPEG audio without an ID3 tag: starts directly with a frame sync. */
export function mpegFrameBytes(): Buffer {
  return Buffer.from([0xff, 0xfb, 0x90, 0x00, ...PADDING]);
}

/** A WebM-looking file whose EBML DocType is `docType` (e.g. 'matroska'). */
export function ebmlBytes(docType: string): Buffer {
  return Buffer.from([...ebmlHeader(docType), ...PADDING]);
}

/** An ISO base media file with the given 4-character major brand. */
export function mp4BytesWithBrand(brand: string): Buffer {
  return Buffer.from([...mp4Header(brand), ...PADDING]);
}

/** Canonical 44-byte WAV header plus `seconds` of silence at `byteRate` bytes per second. */
export function wavOf(seconds: number, byteRate = 32_000): { buffer: Buffer; format: 'wav' } {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(byteRate, 28);
  header.write('data', 36, 'ascii');
  return { buffer: Buffer.concat([header, Buffer.alloc(seconds * byteRate)]), format: 'wav' };
}

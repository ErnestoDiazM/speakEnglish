import { describe, expect, it } from 'vitest';
import { pickMimeType } from './recorder';

describe('pickMimeType', () => {
  it('elige el primer formato soportado en orden de preferencia', () => {
    expect(pickMimeType(() => true)).toBe('audio/webm;codecs=opus');
    expect(pickMimeType((t) => t === 'audio/mp4')).toBe('audio/mp4');
    expect(pickMimeType((t) => t.startsWith('audio/ogg'))).toBe('audio/ogg;codecs=opus');
  });

  it('sin soporte devuelve undefined (el navegador elige)', () => {
    expect(pickMimeType(() => false)).toBeUndefined();
  });
});

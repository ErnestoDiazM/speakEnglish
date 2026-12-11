import { describe, expect, it } from 'vitest';
import { isSilent, pickMimeType, rms } from './recorder';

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

describe('deteccion de silencio', () => {
  it('rms de ceros es 0 y de una senal constante es su amplitud', () => {
    expect(rms(new Float32Array(128))).toBe(0);
    expect(rms(new Float32Array(128).fill(0.5))).toBeCloseTo(0.5);
    expect(rms([])).toBe(0);
  });

  it('microfono silenciado o ruido de sala cuentan como silencio; una voz no', () => {
    expect(isSilent(0)).toBe(true);
    expect(isSilent(0.004)).toBe(true);
    expect(isSilent(0.05)).toBe(false);
  });

  it('si no se pudo medir, no se bloquea el envio', () => {
    expect(isSilent(null)).toBe(false);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';

/** Lee los tokens `--color-*` directamente de globals.css: es la fuente de verdad. */
function readTokens(): Record<string, string> {
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  const tokens: Record<string, string> = {};
  for (const [, name, hex] of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[name as string] = (hex as string).toLowerCase();
  }
  return tokens;
}

const tokens = readTokens();
const color = (name: string): string => {
  const value = tokens[name];
  if (!value) throw new Error(`Falta el token --color-${name} en globals.css`);
  return value;
};

const PAGE_SURFACES = [
  'background',
  'surface-container-lowest',
  'surface-container-low',
  'surface-container',
];

describe('tokens de color', () => {
  it('conserva los valores de la especificacion', () => {
    expect(color('primary')).toBe('#780026');
    expect(color('outline')).toBe('#8c7072');
    expect(color('background')).toBe('#f9f9f7');
  });

  it.each(PAGE_SURFACES)('texto principal y secundario pasan AA 4.5 sobre %s', (surface) => {
    expect(contrastRatio(color('on-surface'), color(surface))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(color('on-surface-variant'), color(surface))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['background', 'surface-container'])(
    'primary y secondary pasan AA sobre %s',
    (surface) => {
      expect(contrastRatio(color('primary'), color(surface))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(color('secondary'), color(surface))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('on-primary pasa AA sobre primary y primary-container (avatar)', () => {
    expect(contrastRatio(color('on-primary'), color('primary'))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(color('on-primary'), color('primary-container'))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('forma correcta, error y banner de pista pasan AA', () => {
    expect(
      contrastRatio(color('on-secondary-container'), color('secondary-container')),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(color('on-error-container'), color('error-container')),
    ).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(color('on-surface'), color('secondary-container'))).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(
      contrastRatio(color('on-surface-variant'), color('secondary-container')),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it.each(PAGE_SURFACES)('el borde de control (outline) pasa 1.4.11 (3:1) sobre %s', (surface) => {
    expect(contrastRatio(color('outline'), color(surface))).toBeGreaterThanOrEqual(3);
  });

  it('el anillo de foco (on-surface) pasa 3:1 sobre cada superficie', () => {
    for (const surface of PAGE_SURFACES) {
      expect(contrastRatio(color('on-surface'), color(surface))).toBeGreaterThanOrEqual(3);
    }
  });

  it('outline-variant es solo decorativo: se documenta que NO sirve de borde de control', () => {
    expect(contrastRatio(color('outline-variant'), color('background'))).toBeLessThan(3);
  });
});

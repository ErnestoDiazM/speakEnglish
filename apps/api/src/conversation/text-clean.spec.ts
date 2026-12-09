import { cleanText, stripInvisibleChars } from './text-clean';

describe('text cleaning', () => {
  it('removes control, bidi and zero-width characters but keeps newline and tab', () => {
    const dirty = 'a\u0000b‮c​d\ne\tf\u0007';
    expect(stripInvisibleChars(dirty)).toBe('abcd\ne\tf');
  });

  it('cleanText trims strings and ignores other values', () => {
    expect(cleanText({ value: '  ​hi\u0000  ' })).toBe('hi');
    expect(cleanText({ value: 5 })).toBe(5);
  });
});

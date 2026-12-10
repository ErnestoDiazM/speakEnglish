import { describe, expect, it } from 'vitest';
import { splitByChanges } from './highlight';

describe('splitByChanges', () => {
  it('parte la frase en texto y fragmentos en orden', () => {
    expect(splitByChanges('I am agree with you and he go home', ['am agree', 'he go'])).toEqual([
      { type: 'text', text: 'I ' },
      { type: 'fragment', text: 'am agree', changeIndex: 0 },
      { type: 'text', text: ' with you and ' },
      { type: 'fragment', text: 'he go', changeIndex: 1 },
      { type: 'text', text: ' home' },
    ]);
  });

  it('no solapa: cada busqueda empieza donde termino el fragmento anterior', () => {
    const segments = splitByChanges('go go go', ['go', 'go']);
    expect(segments.filter((s) => s.type === 'fragment')).toHaveLength(2);
    expect(segments.map((s) => s.text).join('')).toBe('go go go');
  });

  it('un `from` que no aparece no genera fragmento, y los demas siguen funcionando', () => {
    expect(splitByChanges('hello world', ['nope', 'world'])).toEqual([
      { type: 'text', text: 'hello ' },
      { type: 'fragment', text: 'world', changeIndex: 1 },
    ]);
  });

  it('ignora `from` vacios y devuelve el texto entero sin cambios', () => {
    expect(splitByChanges('hello', [''])).toEqual([{ type: 'text', text: 'hello' }]);
    expect(splitByChanges('', ['x'])).toEqual([]);
  });

  it('trata el marcado como texto: nunca interpreta HTML', () => {
    const text = '<img src=x onerror=alert(1)> I am agree';
    const segments = splitByChanges(text, ['<img src=x onerror=alert(1)>']);
    expect(segments[0]).toEqual({
      type: 'fragment',
      text: '<img src=x onerror=alert(1)>',
      changeIndex: 0,
    });
    expect(segments.map((s) => s.text).join('')).toBe(text);
  });
});

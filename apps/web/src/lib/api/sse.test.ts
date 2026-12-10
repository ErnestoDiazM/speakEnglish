import { describe, expect, it } from 'vitest';
import { createSseParser } from './sse';

describe('createSseParser', () => {
  it('lee un evento completo', () => {
    const parser = createSseParser();
    expect(parser.push('event: delta\ndata: {"text":"Hi"}\n\n')).toEqual([
      { event: 'delta', data: '{"text":"Hi"}' },
    ]);
  });

  it('une un evento partido entre chunks, incluso en mitad de una linea', () => {
    const parser = createSseParser();
    expect(parser.push('event: del')).toEqual([]);
    expect(parser.push('ta\ndata: {"te')).toEqual([]);
    expect(parser.push('xt":"Hi"}\n')).toEqual([]);
    expect(parser.push('\n')).toEqual([{ event: 'delta', data: '{"text":"Hi"}' }]);
  });

  it('devuelve varios eventos de un solo chunk y deja el resto en espera', () => {
    const parser = createSseParser();
    const out = parser.push(
      'event: delta\ndata: {"text":"a"}\n\nevent: delta\ndata: {"text":"b"}\n\nevent: done\ndata: {}\n\nevent: del',
    );
    expect(out.map((m) => m.event)).toEqual(['delta', 'delta', 'done']);
    expect(parser.push('ta\ndata: {"text":"c"}\n\n')).toEqual([
      { event: 'delta', data: '{"text":"c"}' },
    ]);
  });

  it('entiende CRLF aunque el \\r\\n llegue partido', () => {
    const parser = createSseParser();
    expect(parser.push('event: done\r\ndata: {}\r')).toEqual([]);
    expect(parser.push('\n\r\n')).toEqual([{ event: 'done', data: '{}' }]);
  });

  it('ignora comentarios y bloques sin campos, y une lineas data multiples', () => {
    const parser = createSseParser();
    expect(parser.push(': keep-alive\n\n')).toEqual([]);
    expect(parser.push('data: uno\ndata: dos\n\n')).toEqual([
      { event: 'message', data: 'uno\ndos' },
    ]);
  });

  it('transporta el evento error sin interpretarlo', () => {
    const parser = createSseParser();
    expect(parser.push('event: error\ndata: {"code":"INTERNAL_ERROR","message":"x"}\n\n')).toEqual([
      { event: 'error', data: '{"code":"INTERNAL_ERROR","message":"x"}' },
    ]);
  });
});

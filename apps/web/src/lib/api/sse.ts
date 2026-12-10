export interface SseMessage {
  event: string;
  data: string;
}

/**
 * Parser incremental de Server-Sent Events. `push` recibe texto ya decodificado (los chunks de
 * red pueden cortar un evento por cualquier parte) y devuelve solo los eventos completos, es
 * decir, terminados por una linea en blanco. Un bloque sin terminar queda a la espera.
 */
export function createSseParser(): { push: (chunk: string) => SseMessage[] } {
  let buffer = '';

  return {
    push(chunk) {
      buffer += chunk;
      // Un '\r' final puede ser la mitad de un '\r\n': se espera al siguiente chunk.
      const held = buffer.endsWith('\r') ? '\r' : '';
      const ready = (held ? buffer.slice(0, -1) : buffer).replace(/\r\n?/g, '\n');
      const blocks = ready.split('\n\n');
      buffer = (blocks.pop() ?? '') + held;
      return blocks.flatMap((block) => {
        const message = parseBlock(block);
        return message ? [message] : [];
      });
    },
  };
}

function parseBlock(block: string): SseMessage | null {
  let event = 'message';
  const data: string[] = [];
  let seenField = false;
  for (const line of block.split('\n')) {
    if (line === '' || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const raw = colon === -1 ? '' : line.slice(colon + 1);
    const value = raw.startsWith(' ') ? raw.slice(1) : raw;
    if (field === 'event') {
      event = value;
      seenField = true;
    } else if (field === 'data') {
      data.push(value);
      seenField = true;
    }
  }
  return seenField ? { event, data: data.join('\n') } : null;
}

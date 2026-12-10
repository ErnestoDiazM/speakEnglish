type Segment =
  { type: 'text'; text: string } | { type: 'fragment'; text: string; changeIndex: number };

/**
 * Parte `text` en nodos de texto y fragmentos, uno por cada `from` (en orden, sin solaparse,
 * buscando con indexOf desde el final del fragmento anterior). Un `from` que no se encuentra no
 * genera fragmento (su tarjeta existe igual). Nunca produce HTML: el resultado se pinta como texto.
 */
export function splitByChanges(text: string, froms: readonly string[]): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  froms.forEach((from, changeIndex) => {
    if (!from) return;
    const at = text.indexOf(from, cursor);
    if (at === -1) return;
    if (at > cursor) segments.push({ type: 'text', text: text.slice(cursor, at) });
    segments.push({ type: 'fragment', text: from, changeIndex });
    cursor = at + from.length;
  });
  if (cursor < text.length) segments.push({ type: 'text', text: text.slice(cursor) });
  return segments;
}

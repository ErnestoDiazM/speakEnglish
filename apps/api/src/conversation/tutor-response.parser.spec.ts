import { TutorResponseParser } from './tutor-response.parser';

const D = '<<<CORRECTIONS>>>';
const GOOD = {
  original: 'I has a dog',
  corrected: 'I have a dog',
  changes: [{ from: 'has', to: 'have', explanation: 'Con "I" se usa "have".' }],
  isCorrect: false,
};

function run(chunks: string[]) {
  const parser = new TutorResponseParser();
  const deltas = chunks.map((c) => parser.push(c)).filter(Boolean);
  const end = parser.finish();
  if (end.text) deltas.push(end.text);
  return { deltas, text: deltas.join(''), corrections: end.corrections };
}

describe('TutorResponseParser', () => {
  it('parses reply and corrections arriving in one chunk', () => {
    const r = run([`Nice! What breed?\n${D}\n${JSON.stringify(GOOD)}`]);
    expect(r.text).toBe('Nice! What breed?');
    expect(r.corrections).toEqual(GOOD);
  });

  it('streams text before the delimiter appears', () => {
    const parser = new TutorResponseParser();
    expect(parser.push('Hello there. ')).toBe('Hello there.');
    expect(parser.push('How are you?')).toBe(' How are you?');
  });

  it('handles a delimiter split across many chunks', () => {
    const json = JSON.stringify(GOOD);
    const r = run([
      'Great!\n<<<',
      'CORR',
      'ECTIONS',
      '>',
      '>>\n',
      json.slice(0, 10),
      json.slice(10),
    ]);
    expect(r.text).toBe('Great!');
    expect(r.corrections).toEqual(GOOD);
  });

  it('releases a held partial delimiter that turns out to be plain text', () => {
    const r = run(['a <<', '< b is fine']);
    expect(r.text).toBe('a <<< b is fine');
    expect(r.corrections).toBeNull();
  });

  it('treats everything as reply when the delimiter is absent', () => {
    const r = run(['Just a reply.', ' No corrections.\n']);
    expect(r.text).toBe('Just a reply. No corrections.');
    expect(r.corrections).toBeNull();
  });

  it('returns null for invalid JSON without throwing', () => {
    expect(run([`Hi.\n${D}\n{not json`]).corrections).toBeNull();
    expect(run([`Hi.\n${D}\n`]).corrections).toBeNull();
  });

  it('returns null when the JSON violates the schema', () => {
    expect(run([`Hi.\n${D}\n{"original":"a"}`]).corrections).toBeNull();
  });

  it('accepts ```json fences', () => {
    const r = run([`Hi.\n${D}\n\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\``]);
    expect(r.corrections).toEqual(GOOD);
  });

  it('trims more than 5 changes to the first 5', () => {
    const change = { from: 'a', to: 'b', explanation: 'x' };
    const big = { ...GOOD, changes: Array.from({ length: 8 }, () => change) };
    const r = run([`Hi.\n${D}\n${JSON.stringify(big)}`]);
    expect(r.corrections?.changes).toHaveLength(5);
  });

  it('ignores leading whitespace and emits nothing for empty output', () => {
    expect(run(['\n\n  Hello']).text).toBe('Hello');
    expect(run([]).text).toBe('');
  });
});

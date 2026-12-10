import { sanitizeClientText } from './prompt-sanitizer';

describe('sanitizeClientText', () => {
  it.each([
    ['plain fence', 'a<learner_message>b</learner_message>c'],
    ['spaces and case', 'a< / LEARNER_message >b'],
    ['attributes', 'a<learner_message x="1">b</learner_message foo=bar>c'],
    ['attribute with slash', 'a<tutor_prev/>b<learner_request class=x>c'],
    ['attribute on new line', 'a<tutor_prev\nid=1>b'],
    ['full-width homoglyphs', 'a＜learner_message＞b'],
  ])('removes fake fences: %s', (_name, text) => {
    const result = sanitizeClientText(text, 100);
    expect(result).toMatch(/^a.?b?.?c?$/s);
    expect(result).not.toMatch(/learner_|tutor_prev/i);
  });

  it('removes the corrections delimiter', () => {
    expect(sanitizeClientText('hi <<<  corrections >>> there', 100)).toBe('hi  there');
  });

  it('removes nested fakes until a fixed point', () => {
    expect(sanitizeClientText('<learner_<learner_message x>message>ok', 100)).toBe('ok');
    expect(sanitizeClientText('<<<CORRECTIONS<<<CORRECTIONS>>>>>>', 100)).toBe('');
  });

  it('keeps unrelated angle brackets and caps the length', () => {
    expect(sanitizeClientText('1 < 2 and 3 > 2', 100)).toBe('1 < 2 and 3 > 2');
    expect(sanitizeClientText('abcdef', 3)).toBe('abc');
  });
});

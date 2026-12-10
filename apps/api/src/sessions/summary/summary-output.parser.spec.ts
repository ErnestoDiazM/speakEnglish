import { parseSummaryOutput } from './summary-output.parser';

const valid = {
  achievements: ['Hablaste con claridad.'],
  recurringErrors: [
    {
      pattern: 'Past tense',
      explanation: 'Usa el pasado irregular.',
      examples: [{ from: 'goed', to: 'went' }],
    },
  ],
  practicePhrases: ['I went home.', 'She ate dinner.', 'We saw a film.'],
  suggestedLevel: 'B1',
};

describe('parseSummaryOutput', () => {
  it('parses a valid object', () => {
    expect(parseSummaryOutput(JSON.stringify(valid))).toEqual(valid);
  });

  it('tolerates a markdown fence and stray prose around the JSON', () => {
    expect(parseSummaryOutput(`Sure!\n\`\`\`json\n${JSON.stringify(valid)}\n\`\`\``)).toEqual(
      valid,
    );
  });

  it('skips stray braces in the prose around the JSON', () => {
    const raw = `I will answer as {JSON}: \`\`\`json\n${JSON.stringify(valid)}\n\`\`\` Done {ok}.`;

    expect(parseSummaryOutput(raw)).toEqual(valid);
  });

  it('keeps braces and quotes that live inside string values', () => {
    const tricky = { ...valid, achievements: ['Usaste "{I am}" bien \\ muy bien.'] };

    expect(parseSummaryOutput(`ok ${JSON.stringify(tricky)} end`)).toEqual(tricky);
  });

  it('takes the first valid object when a draft precedes the answer', () => {
    const raw = `{"draft": true} ${JSON.stringify(valid)}`;

    expect(parseSummaryOutput(raw)).toEqual(valid);
  });

  it('returns null for a truncated answer even if an inner object closed', () => {
    const cut = JSON.stringify(valid).slice(0, 120);

    expect(parseSummaryOutput(cut)).toBeNull();
  });

  it('turns a missing suggestedLevel into null', () => {
    const rest: Partial<typeof valid> = { ...valid };
    delete rest.suggestedLevel;

    expect(parseSummaryOutput(JSON.stringify(rest))?.suggestedLevel).toBeNull();
  });

  it.each([
    ['an empty answer', ''],
    ['plain text', 'Great job today!'],
    ['broken JSON', '{"achievements": ["a"'],
    ['no achievements', JSON.stringify({ ...valid, achievements: [] })],
    ['too few practice phrases', JSON.stringify({ ...valid, practicePhrases: ['one'] })],
    [
      'too many practice phrases',
      JSON.stringify({ ...valid, practicePhrases: Array(6).fill('x') }),
    ],
    ['an unknown level', JSON.stringify({ ...valid, suggestedLevel: 'B2' })],
    ['a wrong type', JSON.stringify({ ...valid, achievements: 'nice' })],
    ['an oversized text', JSON.stringify({ ...valid, achievements: ['a'.repeat(201)] })],
  ])('returns null for %s', (_name, raw) => {
    expect(parseSummaryOutput(raw)).toBeNull();
  });
});

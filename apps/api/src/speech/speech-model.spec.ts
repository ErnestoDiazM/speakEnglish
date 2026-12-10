import { SPEECH_TO_TEXT_ENTRY } from '../llm/free-models';
import { resolveQuotaLimits } from '../quota/quota-limits';
import { validateSpeechModel } from './speech-model';

const limits = resolveQuotaLimits(undefined);

describe('validateSpeechModel', () => {
  it('accepts the default model with the default budgets', () => {
    expect(() => validateSpeechModel(SPEECH_TO_TEXT_ENTRY, limits)).not.toThrow();
  });

  it('refuses a model outside the speech-to-text allow-list', () => {
    expect(() =>
      validateSpeechModel({ provider: 'groq', model: 'whisper-large-v3' }, limits),
    ).toThrow('not in the free speech-to-text allow-list');
  });

  it.each(['REQUESTS', 'AUDIO_SECONDS'])('refuses a missing %s budget', (metric) => {
    const withoutBudget = new Map(limits);
    withoutBudget.delete(`groq:whisper-large-v3-turbo:${metric}`);

    expect(() => validateSpeechModel(SPEECH_TO_TEXT_ENTRY, withoutBudget)).toThrow(metric);
  });
});

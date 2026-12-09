import { AllProvidersExhaustedError } from '../../llm/llm.errors';
import { serializeSseEvent, toStreamErrorEvent } from './tutor-sse.serializer';

describe('serializeSseEvent', () => {
  it('frames a delta as event + single-line data', () => {
    expect(serializeSseEvent({ type: 'delta', text: 'Hi\nthere' })).toBe(
      'event: delta\ndata: {"text":"Hi\\nthere"}\n\n',
    );
  });

  it('frames corrections, including the null case', () => {
    expect(serializeSseEvent({ type: 'corrections', corrections: null })).toBe(
      'event: corrections\ndata: {"corrections":null}\n\n',
    );
  });

  it('frames done with an empty object', () => {
    expect(serializeSseEvent({ type: 'done' })).toBe('event: done\ndata: {}\n\n');
  });

  it('frames error with code and message only', () => {
    expect(serializeSseEvent({ type: 'error', code: 'X', message: 'm' })).toBe(
      'event: error\ndata: {"code":"X","message":"m"}\n\n',
    );
  });
});

describe('toStreamErrorEvent', () => {
  it('maps exhausted providers to QUOTA_EXHAUSTED', () => {
    expect(toStreamErrorEvent(new AllProvidersExhaustedError(60))).toMatchObject({
      type: 'error',
      code: 'QUOTA_EXHAUSTED',
    });
  });

  it('hides internal error details behind INTERNAL_ERROR', () => {
    const event = toStreamErrorEvent(new Error('groq key sk-secret failed'));

    expect(event).toMatchObject({ type: 'error', code: 'INTERNAL_ERROR' });
    expect(JSON.stringify(event)).not.toContain('secret');
  });
});

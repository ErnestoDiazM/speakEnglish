import { CorrectionsSchema } from '@speak/shared';
import { describe, expect, it } from 'vitest';
import { DEMO_STEPS, createDemoStreamer } from './demo-script';

async function run(userText: string) {
  const streamer = createDemoStreamer(0);
  const events = [];
  for await (const event of streamer(
    { scenario: 'small-talk', level: 'B1', history: [], userText },
    new AbortController().signal,
  )) {
    events.push(event);
  }
  return events;
}

describe('guion de demo', () => {
  it('todas las correcciones del guion cumplen el esquema compartido', () => {
    for (const step of DEMO_STEPS)
      expect(CorrectionsSchema.safeParse(step.corrections).success).toBe(true);
  });

  it('emite deltas, correcciones y done, sin red', async () => {
    const events = await run(DEMO_STEPS[0]!.userLine);
    expect(events[0]?.type).toBe('delta');
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect(events.find((e) => e.type === 'corrections')).toMatchObject({
      corrections: DEMO_STEPS[0]!.corrections,
    });
    const text = events.flatMap((e) => (e.type === 'delta' ? [e.text] : [])).join('');
    expect(text).toBe(DEMO_STEPS[0]!.tutor);
  });

  it('si el alumno edita la frase, no se muestran correcciones del guion', async () => {
    const events = await run('Something else');
    expect(events.find((e) => e.type === 'corrections')).toMatchObject({ corrections: null });
  });
});

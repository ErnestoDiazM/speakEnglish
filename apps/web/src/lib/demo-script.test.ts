import { CorrectionsSchema, SCENARIOS, type Scenario } from '@speak/shared';
import { describe, expect, it } from 'vitest';
import { DEMO_HINTS, DEMO_SCRIPTS, createDemoStreamer, demoSteps } from './demo-script';

async function run(userText: string, scenario: Scenario = 'small-talk') {
  const streamer = createDemoStreamer(0);
  const events = [];
  for await (const event of streamer(
    { scenario, level: 'B1', history: [], userText },
    new AbortController().signal,
  )) {
    events.push(event);
  }
  return events;
}

const tutorText = (events: Awaited<ReturnType<typeof run>>) =>
  events.flatMap((e) => (e.type === 'delta' ? [e.text] : [])).join('');

describe('guion de demo', () => {
  it('hay un guion para cada situacion', () => {
    for (const scenario of SCENARIOS) expect(DEMO_SCRIPTS[scenario].length).toBeGreaterThan(0);
  });

  it('todas las correcciones cumplen el esquema y senalan texto que existe', () => {
    for (const scenario of SCENARIOS) {
      for (const step of DEMO_SCRIPTS[scenario]) {
        const { corrections } = step;
        expect(CorrectionsSchema.safeParse(corrections).success).toBe(true);
        expect(corrections.original).toBe(step.userLine);
        for (const change of corrections.changes) {
          expect(corrections.original).toContain(change.from);
          expect(corrections.corrected).toContain(change.to);
        }
      }
    }
  });

  it('emite deltas, correcciones y done, sin red', async () => {
    const [first] = demoSteps('small-talk');
    const events = await run(first!.userLine);
    expect(events[0]?.type).toBe('delta');
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect(events.find((e) => e.type === 'corrections')).toMatchObject({
      corrections: first!.corrections,
    });
    expect(tutorText(events)).toBe(first!.tutor);
  });

  it('usa el guion de la situacion pedida', async () => {
    const [first] = demoSteps('job-interview');
    const events = await run(first!.userLine, 'job-interview');
    expect(tutorText(events)).toBe(first!.tutor);
    expect(tutorText(events)).toContain('Sam');
  });

  it('si el alumno edita la frase, no se muestran correcciones del guion', async () => {
    const events = await run('Something else');
    expect(events.find((e) => e.type === 'corrections')).toMatchObject({ corrections: null });
  });

  it('la pista "next-idea" sale del guion de la situacion', () => {
    expect(DEMO_HINTS['next-idea']('restaurant', 1).suggestion).toBe(
      demoSteps('restaurant')[1]!.corrections.corrected,
    );
  });
});

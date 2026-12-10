import type { Corrections, TutorStreamEvent } from '@speak/shared';
import { SessionTurnRecorder } from './session-turn-recorder';
import type { SessionRepository } from './session.repository';

const CORRECTIONS: Corrections = {
  original: 'I goed',
  corrected: 'I went',
  changes: [{ from: 'goed', to: 'went', explanation: 'Pasado irregular.' }],
  isCorrect: false,
};

async function collect(stream: AsyncGenerator<TutorStreamEvent, void, void>) {
  const events: TutorStreamEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
}

function build(appendTurn: jest.Mock = jest.fn(async () => 'saved')) {
  const recorder = new SessionTurnRecorder({ appendTurn } as unknown as SessionRepository);
  return { recorder, appendTurn };
}

describe('SessionTurnRecorder', () => {
  it('stores the turn when corrections arrive, before forwarding that event', async () => {
    const order: string[] = [];
    const { recorder, appendTurn } = build(
      jest.fn(async () => {
        order.push('saved');
      }),
    );
    async function* events(): AsyncGenerator<TutorStreamEvent, void, void> {
      yield { type: 'delta', text: 'Hi' };
      yield { type: 'corrections', corrections: CORRECTIONS };
      yield { type: 'done' };
    }

    const seen: string[] = [];
    for await (const event of recorder.record('s1', 'I goed', events())) {
      seen.push(event.type);
      if (event.type === 'corrections') order.push('forwarded');
    }

    expect(seen).toEqual(['delta', 'corrections', 'done']);
    expect(order).toEqual(['saved', 'forwarded']);
    expect(appendTurn).toHaveBeenCalledWith('s1', { userText: 'I goed', corrections: CORRECTIONS });
  });

  it('stores corrections: null as a turn without adjustments', async () => {
    const { recorder, appendTurn } = build();
    async function* events(): AsyncGenerator<TutorStreamEvent, void, void> {
      yield { type: 'corrections', corrections: null };
      yield { type: 'done' };
    }

    await collect(recorder.record('s1', 'Hello', events()));

    expect(appendTurn).toHaveBeenCalledWith('s1', { userText: 'Hello', corrections: null });
  });

  it('stores nothing when the stream fails before corrections, and rethrows', async () => {
    const { recorder, appendTurn } = build();
    async function* events(): AsyncGenerator<TutorStreamEvent, void, void> {
      yield { type: 'delta', text: 'Hi' };
      throw new Error('boom');
    }

    await expect(collect(recorder.record('s1', 'Hello', events()))).rejects.toThrow('boom');

    expect(appendTurn).not.toHaveBeenCalled();
  });

  it('stores nothing and closes the inner stream when the consumer leaves early', async () => {
    const { recorder, appendTurn } = build();
    let innerClosed = false;
    async function* events(): AsyncGenerator<TutorStreamEvent, void, void> {
      try {
        yield { type: 'delta', text: 'Hi' };
        yield { type: 'corrections', corrections: CORRECTIONS };
      } finally {
        innerClosed = true;
      }
    }

    const stream = recorder.record('s1', 'Hello', events());
    await stream.next();
    await stream.return();

    expect(innerClosed).toBe(true);
    expect(appendTurn).not.toHaveBeenCalled();
  });

  it.each(['closed', 'full', 'missing'])(
    'keeps streaming and warns without data when the session is %s',
    async (result) => {
      const { recorder } = build(jest.fn(async () => result));
      const warnings: string[] = [];
      (recorder as unknown as { logger: { warn: (m: string) => void } }).logger.warn = (m) =>
        warnings.push(m);
      async function* events(): AsyncGenerator<TutorStreamEvent, void, void> {
        yield { type: 'corrections', corrections: CORRECTIONS };
        yield { type: 'done' };
      }

      const seen = await collect(recorder.record('s1', 'private text', events()));

      expect(seen.map((e) => e.type)).toEqual(['corrections', 'done']);
      expect(warnings).toEqual([`turn not stored: session ${result}`]);
    },
  );

  it('keeps streaming when saving fails and logs only the error class', async () => {
    const { recorder } = build(
      jest.fn(async () => {
        throw new TypeError('secret user text in message');
      }),
    );
    const warnings: string[] = [];
    (recorder as unknown as { logger: { warn: (m: string) => void } }).logger.warn = (m) =>
      warnings.push(m);
    async function* events(): AsyncGenerator<TutorStreamEvent, void, void> {
      yield { type: 'corrections', corrections: CORRECTIONS };
      yield { type: 'done' };
    }

    const seen = await collect(recorder.record('s1', 'Hello', events()));

    expect(seen.map((e) => e.type)).toEqual(['corrections', 'done']);
    expect(warnings).toEqual(['could not store a turn error=TypeError']);
  });
});

import type { Corrections } from '@speak/shared';
import type { ChatRequest, TutorStreamer, WebTutorEvent } from './api/chat';

/** Etiqueta exacta del modo demo (cabecera y turnos). */
export const DEMO_LABEL = 'Modo demo: respuestas de ejemplo, no es IA en vivo';

interface DemoStep {
  /** Frase del alumno con un error tipico; es la que el dock trae precargada. */
  userLine: string;
  tutor: string;
  corrections: Corrections;
}

/** Guion de "Charla casual" con Jamie. Todo local: no llama a la API. */
export const DEMO_STEPS: readonly DemoStep[] = [
  {
    userLine: 'Hi! I am new in this event. And you?',
    tutor:
      "Hey, nice to meet you! I'm Jamie. I came with a coworker, but I don't know many people either. What do you do for work?",
    corrections: {
      original: 'Hi! I am new in this event. And you?',
      corrected: 'Hi! I am new to this event. And you?',
      changes: [
        {
          from: 'new in this',
          to: 'new to this',
          explanation: 'Con "new" se usa "to": "new to this event".',
        },
      ],
      isCorrect: false,
    },
  },
  {
    userLine: 'I work like a developer in a small company.',
    tutor:
      "Oh, cool! Do you enjoy it? I've always wondered what a normal day looks like for a developer.",
    corrections: {
      original: 'I work like a developer in a small company.',
      corrected: 'I work as a developer in a small company.',
      changes: [
        {
          from: 'like a developer',
          to: 'as a developer',
          explanation: 'Para decir tu profesión se usa "as"; "like" sirve para comparar.',
        },
      ],
      isCorrect: false,
    },
  },
  {
    userLine: 'Yes, I enjoy it. I am liking to solve problems.',
    tutor: "That makes sense. So what do you do when you're not solving problems? Any hobbies?",
    corrections: {
      original: 'Yes, I enjoy it. I am liking to solve problems.',
      corrected: 'Yes, I enjoy it. I like solving problems.',
      changes: [
        {
          from: 'am liking to solve',
          to: 'like solving',
          explanation: 'Con "like" no se usa el presente continuo: "I like solving".',
        },
      ],
      isCorrect: false,
    },
  },
  {
    userLine: 'I play football in weekends and I cook.',
    tutor:
      "That sounds like a great weekend! I'll let you go enjoy the event. It was really nice talking to you.",
    corrections: {
      original: 'I play football in weekends and I cook.',
      corrected: 'I play football on weekends and I cook.',
      changes: [
        {
          from: 'in weekends',
          to: 'on weekends',
          explanation: 'Con los fines de semana se usa "on": "on weekends".',
        },
      ],
      isCorrect: false,
    },
  },
];

/** Pistas fijas del demo: "Si te trabas" no llama a /api/hint. */
export const DEMO_HINTS = {
  'next-idea': (step: number) => ({
    suggestion: DEMO_STEPS[step]?.corrections.corrected ?? 'It was nice talking to you.',
    note: 'Ejemplo del modo demo: una frase correcta para seguir.',
  }),
  'how-to-say': () => ({
    suggestion: 'Could you say that again, please?',
    note: 'Ejemplo del modo demo: útil cuando no entiendes algo.',
  }),
} as const;

const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('aborted', 'AbortError'));
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('aborted', 'AbortError'));
      },
      { once: true },
    );
  });

/**
 * Simula el stream del tutor con el guion. Cada llamada avanza un paso. Las correcciones solo
 * se muestran si el alumno envio la frase del guion tal cual; si la edito, `null`.
 */
export function createDemoStreamer(delayMs = 35): TutorStreamer {
  let step = 0;
  return async function* demoStream(
    request: ChatRequest,
    signal: AbortSignal,
  ): AsyncGenerator<WebTutorEvent, void, void> {
    const current = DEMO_STEPS[Math.min(step, DEMO_STEPS.length - 1)]!;
    step += 1;
    await sleep(delayMs * 8, signal);
    for (const word of current.tutor.split(/(?<=\s)/)) {
      yield { type: 'delta', text: word };
      await sleep(delayMs, signal);
    }
    const unchanged = request.userText.trim() === current.userLine;
    yield { type: 'corrections', corrections: unchanged ? current.corrections : null };
    yield { type: 'done' };
  };
}

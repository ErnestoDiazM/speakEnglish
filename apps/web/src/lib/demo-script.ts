import type { Corrections, Scenario } from '@speak/shared';
import type { ChatRequest, TutorStreamer, WebTutorEvent } from './api/chat';

/** Etiqueta del modo demo (cabecera y turnos); en movil la barra usa DEMO_LABEL_SHORT. */
export const DEMO_LABEL = 'Modo demo: respuestas de ejemplo, no es IA en vivo';
/** Version corta para movil, donde la larga ocupa dos lineas. */
export const DEMO_LABEL_SHORT = 'Ejemplo · no es IA en vivo';

interface DemoStep {
  /** Frase del alumno con un error tipico; es la que el dock trae precargada. */
  userLine: string;
  tutor: string;
  corrections: Corrections;
}

/**
 * Guiones locales, uno por situacion: no llaman a la API. Cada frase del alumno trae un error
 * tipico de hispanohablantes y su correccion; el tutor responde como su personaje.
 */
export const DEMO_SCRIPTS: Record<Scenario, readonly DemoStep[]> = {
  'job-interview': [
    {
      userLine: 'Hello, thank you for receive me today.',
      tutor:
        "Thanks for coming in! I'm Sam, the hiring manager. To start, could you tell me a little about your experience?",
      corrections: {
        original: 'Hello, thank you for receive me today.',
        corrected: 'Hello, thank you for having me today.',
        changes: [
          {
            from: 'for receive me',
            to: 'for having me',
            explanation:
              'Después de "for" va un verbo en -ing; la frase natural es "thank you for having me".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'I have experience of five years in backend development.',
      tutor: 'Great. What kind of projects have you worked on recently?',
      corrections: {
        original: 'I have experience of five years in backend development.',
        corrected: 'I have five years of experience in backend development.',
        changes: [
          {
            from: 'experience of five years',
            to: 'five years of experience',
            explanation: 'El tiempo va primero: "five years of experience".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'Last year I have built an API for a bank.',
      tutor:
        'Interesting! What was the biggest challenge in that project, and how did you handle it?',
      corrections: {
        original: 'Last year I have built an API for a bank.',
        corrected: 'Last year I built an API for a bank.',
        changes: [
          {
            from: 'I have built',
            to: 'I built',
            explanation:
              'Con un momento terminado ("last year") se usa el pasado simple: "I built".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'The biggest challenge was the security, so I learned a lot about it.',
      tutor: "That's a very good answer. Thank you for your time today; we'll be in touch soon.",
      corrections: {
        original: 'The biggest challenge was the security, so I learned a lot about it.',
        corrected: 'The biggest challenge was security, so I learned a lot about it.',
        changes: [
          {
            from: 'the security',
            to: 'security',
            explanation: 'Al hablar de algo abstracto en general no se usa "the": "security".',
          },
        ],
        isCorrect: false,
      },
    },
  ],
  restaurant: [
    {
      userLine: "Hi, a table for two, please. We don't have reservation.",
      tutor:
        'No problem, we have a table by the window. Here are your menus. Can I get you something to drink?',
      corrections: {
        original: "Hi, a table for two, please. We don't have reservation.",
        corrected: "Hi, a table for two, please. We don't have a reservation.",
        changes: [
          {
            from: 'have reservation',
            to: 'have a reservation',
            explanation: '"Reservation" es contable y lleva "a": "a reservation".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'Can I have a water without gas, please?',
      tutor:
        'Of course, one still water. Are you ready to order, or do you need a few more minutes?',
      corrections: {
        original: 'Can I have a water without gas, please?',
        corrected: 'Can I have a still water, please?',
        changes: [
          {
            from: 'a water without gas',
            to: 'a still water',
            explanation: 'El agua sin gas es "still water"; con gas, "sparkling water".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'I want the chicken salad, but I am allergic of nuts.',
      tutor:
        "Thanks for telling me. The chicken salad has no nuts, but I'll ask the kitchen to be extra careful.",
      corrections: {
        original: 'I want the chicken salad, but I am allergic of nuts.',
        corrected: 'I want the chicken salad, but I am allergic to nuts.',
        changes: [
          {
            from: 'allergic of',
            to: 'allergic to',
            explanation: 'Se dice "allergic to": "allergic to nuts".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'Everything was delicious. Can you bring me the account, please?',
      tutor:
        "I'm so glad you enjoyed it! Here's your check. You can pay at the table whenever you're ready.",
      corrections: {
        original: 'Everything was delicious. Can you bring me the account, please?',
        corrected: 'Everything was delicious. Can you bring me the check, please?',
        changes: [
          {
            from: 'the account',
            to: 'the check',
            explanation:
              'La cuenta del restaurante es "the check" (EE. UU.) o "the bill"; "account" es una cuenta bancaria.',
          },
        ],
        isCorrect: false,
      },
    },
  ],
  'small-talk': [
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
  ],
  'tech-meeting': [
    {
      userLine: 'Good morning. I can give a quick update about my task.',
      tutor: 'Morning! Sure, go ahead. How is the login page going?',
      corrections: {
        original: 'Good morning. I can give a quick update about my task.',
        corrected: 'Good morning. I can give a quick update on my task.',
        changes: [
          {
            from: 'update about',
            to: 'update on',
            explanation: 'Lo más natural es "an update on": "an update on my task".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'I finished the form yesterday, but the tests are failing since two days.',
      tutor: "Okay, thanks for flagging that. Do you know what's causing the failures?",
      corrections: {
        original: 'I finished the form yesterday, but the tests are failing since two days.',
        corrected: 'I finished the form yesterday, but the tests have been failing for two days.',
        changes: [
          {
            from: 'are failing since two days',
            to: 'have been failing for two days',
            explanation:
              'Para una duración se usa "for" con el present perfect continuo: "have been failing for two days".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'I think is a problem with the test database.',
      tutor: 'That makes sense. Do you need help from someone on the platform team?',
      corrections: {
        original: 'I think is a problem with the test database.',
        corrected: 'I think it is a problem with the test database.',
        changes: [
          {
            from: 'I think is',
            to: 'I think it is',
            explanation: 'En inglés el sujeto no se omite: "I think it is…".',
          },
        ],
        isCorrect: false,
      },
    },
    {
      userLine: 'Yes, please. If someone helps me today, I will can finish it tomorrow.',
      tutor: "Great, I'll ask Priya to pair with you this afternoon. Thanks for the update!",
      corrections: {
        original: 'Yes, please. If someone helps me today, I will can finish it tomorrow.',
        corrected: 'Yes, please. If someone helps me today, I will be able to finish it tomorrow.',
        changes: [
          {
            from: 'will can',
            to: 'will be able to',
            explanation: '"Can" no va después de "will": se usa "will be able to".',
          },
        ],
        isCorrect: false,
      },
    },
  ],
};

/** Guion de la situacion; el de charla casual si llegara una desconocida. */
export const demoSteps = (scenario: Scenario): readonly DemoStep[] =>
  DEMO_SCRIPTS[scenario] ?? DEMO_SCRIPTS['small-talk'];

/** Pistas fijas del demo: "Si te trabas" no llama a /api/hint. */
export const DEMO_HINTS = {
  'next-idea': (scenario: Scenario, step: number) => ({
    suggestion: demoSteps(scenario)[step]?.corrections.corrected ?? 'It was nice talking to you.',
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
 * Simula el stream del tutor con el guion de la situacion pedida.
 * Cada llamada avanza un paso. Las correcciones solo
 * se muestran si el alumno envio la frase del guion tal cual; si la edito, `null`.
 */
export function createDemoStreamer(delayMs = 35): TutorStreamer {
  let step = 0;
  return async function* demoStream(
    request: ChatRequest,
    signal: AbortSignal,
  ): AsyncGenerator<WebTutorEvent, void, void> {
    const steps = demoSteps(request.scenario);
    const current = steps[Math.min(step, steps.length - 1)]!;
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

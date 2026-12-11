import { LEVELS, SCENARIOS, type Level, type Scenario } from '@speak/shared';

/**
 * Datos de presentacion de cada situacion. Los nombres de personaje duplican `persona` de
 * apps/api/src/conversation/prompts/scenarios.ts: scenarios.test.ts los compara para detectar
 * desincronias. No cambia ningun contrato.
 */
export interface ScenarioInfo {
  label: string;
  character: string;
  /** Rol del personaje en minusculas, para "Sam · gerente de contratacion". */
  role: string;
  blurb: string;
  /** Descripcion del personaje para la tarjeta inicial del chat. */
  intro: string;
  /** Frase en ingles para empezar, tocable. */
  starter: string;
}

export const SCENARIO_INFO: Record<Scenario, ScenarioInfo> = {
  'job-interview': {
    label: 'Entrevista de trabajo',
    character: 'Sam',
    role: 'gerente de contratación',
    blurb: 'Cuenta tu experiencia y responde preguntas reales.',
    intro: 'Sam, gerente de contratación en una empresa mediana. Empieza tú.',
    starter: 'Hello, thank you for having me today.',
  },
  restaurant: {
    label: 'En el restaurante',
    character: 'Alex',
    role: 'mesero',
    blurb: 'Pide la comida, pregunta por alérgenos y pide la cuenta.',
    intro: 'Alex, mesero de un restaurante informal. Empieza tú.',
    starter: 'Hi, a table for two, please.',
  },
  'small-talk': {
    label: 'Charla casual',
    character: 'Jamie',
    role: 'alguien que acabas de conocer',
    blurb: 'Conversa sobre pasatiempos, viajes y planes del fin de semana.',
    intro: 'Jamie, alguien que acabas de conocer en un evento. Empieza tú.',
    starter: 'Hi, I am here for the first time. How about you?',
  },
  'tech-meeting': {
    label: 'Reunión técnica',
    character: 'Morgan',
    role: 'líder de ingeniería',
    blurb: 'Cuenta el avance, los bloqueos y los próximos pasos del equipo.',
    intro: 'Morgan, líder de ingeniería de tu equipo de software. Empieza tú.',
    starter: 'Good morning. I can give a quick update on my task.',
  },
};

interface LevelInfo {
  name: string;
  description: string;
  /** Velocidad base de la voz del tutor (SpeechSynthesisUtterance.rate). */
  speechRate: number;
}

export const LEVEL_INFO: Record<Level, LevelInfo> = {
  A2: { name: 'Básico', description: 'frases simples y cortas', speechRate: 0.85 },
  B1: {
    name: 'Intermedio',
    description: 'frases completas, vocabulario cotidiano',
    speechRate: 0.95,
  },
  C1: { name: 'Avanzado', description: 'matices y expresiones naturales', speechRate: 1.05 },
};

export const SCENARIO_COUNT_LABEL = `${SCENARIOS.length} escenarios disponibles`;
export const LEVEL_STEP_LABEL = 'Elige tu nivel';

export const DEFAULT_SCENARIO: Scenario = 'small-talk';
export const DEFAULT_LEVEL: Level = 'B1';

export function parseScenario(value: unknown): Scenario | null {
  return SCENARIOS.find((scenario) => scenario === value) ?? null;
}

export function parseLevel(value: unknown): Level | null {
  return LEVELS.find((level) => level === value) ?? null;
}

/** Ruta de practica. Con `demo` abre la charla de ejemplo (guion local, no llama a la API). */
export function practiceHref(
  scenario: Scenario,
  level: Level,
  { demo = false }: { demo?: boolean } = {},
): string {
  return `/practica?escenario=${scenario}&nivel=${level}${demo ? '&modo=demo' : ''}`;
}

/** Inicio con la situacion y el nivel ya elegidos (p. ej. al volver por falta de consentimiento). */
export function homeHref(scenario: Scenario, level: Level): string {
  return `/?escenario=${scenario}&nivel=${level}`;
}

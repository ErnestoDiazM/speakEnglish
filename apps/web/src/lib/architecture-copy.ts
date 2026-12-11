/**
 * Textos de la vista tecnica para reclutadores: palabras clave, no parrafos. Cada dato debe
 * coincidir con el codigo: modelos en `apps/api/src/llm/free-models.ts`, cuotas en
 * `apps/api/src/quota/quota-limits.ts`, despliegue y decisiones en `docs/adr/`.
 */

export const RECRUITER_TRIGGER_LABEL = '¿Eres reclutador? Ver arquitectura';
export const RECRUITER_TRIGGER_SHORT = 'Ver arquitectura';
export const RECRUITER_CARD_TITLE = '¿Eres reclutador?';
export const RECRUITER_CARD_TEXT =
  'Mira cómo está construido, qué modelos usa y el diagrama de arquitectura.';
export const REPO_LINK_LABEL = 'Ver código en GitHub';

export const ARCH_BADGES: readonly string[] = [
  'Vista técnica · v1.0.0',
  'Multi-proveedor · Fallback',
];
export const ARCH_TITLE = 'Cómo está construido arIA';
export const ARCH_INTRO =
  'Tutor de inglés por voz con streaming en tiempo real, orquestación multi-proveedor y control estricto de cuotas.';

export const ARCH_DIAGRAM_TITLE = 'Arquitectura del sistema';
export const ARCH_DIAGRAM_TAG = 'SSE streaming + zod';

export const ARCH_CLIENT = {
  label: 'Navegador',
  title: 'Next.js',
  apis: ['MediaRecorder', 'speechSynthesis'],
  detail: 'Graba hasta 30 s y lee la respuesta en voz alta.',
  routes: '/ · /api (SSE)',
} as const;

export interface ArchService {
  name: string;
  detail: string;
}

export const ARCH_SERVER = {
  label: 'Dokploy · Traefik',
  tag: 'Docker Swarm',
  services: [
    { name: 'web', detail: 'Next.js standalone' },
    { name: 'api', detail: 'NestJS + DTOs' },
  ] satisfies ArchService[],
  database: { name: 'PostgreSQL + Prisma', detail: 'Cuotas · sesiones opt-in 7 d' },
} as const;

export interface ArchProvider {
  name: string;
  models: string;
}

export const ARCH_AI = {
  label: 'Orquestación IA',
  tag: 'Fallback',
  providers: [
    { name: 'Groq', models: 'Whisper · gpt-oss' },
    { name: 'Google AI Studio', models: 'Gemini Flash-Lite' },
    { name: 'OpenRouter', models: 'Gemma 4 31B' },
  ] satisfies ArchProvider[],
} as const;

export interface ArchDecision {
  kind: 'resilience' | 'privacy';
  title: string;
  detail: string;
}

export const ARCH_DECISIONS_TITLE = 'Decisiones técnicas';
export const ARCH_DECISIONS: readonly ArchDecision[] = [
  {
    kind: 'resilience',
    title: 'Resiliencia y control de cuotas',
    detail:
      'Reserva la cuota en Postgres antes de cada llamada. Ante 429, error o timeout pasa al siguiente proveedor; si se agotan, ofrece la charla de ejemplo.',
  },
  {
    kind: 'privacy',
    title: 'Privacidad y estándar de producción',
    detail:
      'TypeScript estricto, tests unitarios y e2e, CI con escaneo de secretos. Sin cookies ni analítica; las frases guardadas se borran a los 7 días.',
  },
];

export const ARCH_STACK_LABEL = 'Stack';
export const ARCH_STACK: readonly string[] = [
  'TypeScript',
  'NestJS',
  'Next.js',
  'PostgreSQL',
  'Prisma',
  'Docker',
];

export const ARCH_REPO_LABEL = 'Ver código y README';
export const ARCH_CLOSE_CTA = 'Probar la demo';
export const ARCH_CLOSE_LABEL = 'Cerrar la vista técnica';

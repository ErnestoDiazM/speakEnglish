/**
 * Textos de la vista tecnica para reclutadores. Cada dato debe coincidir con el codigo: modelos en
 * `apps/api/src/llm/free-models.ts`, limites en `apps/api/src/quota/quota-limits.ts`, decisiones en `docs/adr/`.
 * Nada de modelos de pago: la app solo usa niveles gratuitos.
 */

export const RECRUITER_TRIGGER_LABEL = '¿Eres reclutador? Ver arquitectura';
export const RECRUITER_TRIGGER_SHORT = 'Ver arquitectura';
export const RECRUITER_CARD_TITLE = '¿Eres reclutador?';
export const RECRUITER_CARD_TEXT =
  'Mira cómo está construido, qué modelos usa y cómo evita pagar por la IA.';

export const ARCH_BADGE = 'Vista técnica · v1.0.0';
export const ARCH_TITLE = 'Cómo está construido arIA';
export const ARCH_INTRO =
  'Tutor de inglés por voz hecho solo con niveles gratuitos de IA. Ningún modelo es de pago y la app nunca supera la cuota gratis.';

export interface ArchStep {
  title: string;
  detail: string;
}

export const ARCH_FLOW_TITLE = 'Recorrido de un turno';
export const ARCH_FLOW: readonly ArchStep[] = [
  { title: 'Navegador', detail: 'Graba hasta 30 s y lee la respuesta con la voz del navegador' },
  {
    title: 'API NestJS',
    detail: 'Valida el audio, aplica límites por IP y reserva cuota en Postgres',
  },
  {
    title: 'Modelos gratis',
    detail: 'Whisper transcribe; el modelo responde y corrige en una llamada',
  },
  { title: 'Respuesta', detail: 'Llega palabra a palabra (SSE) y la corrección se valida con zod' },
];

export interface ArchModel {
  label: string;
  value: string;
  note: string;
}

export const ARCH_MODELS_TITLE = 'Modelos, todos en nivel gratuito';
export const ARCH_MODELS: readonly ArchModel[] = [
  {
    label: 'Transcripción',
    value: 'Whisper large v3 turbo (Groq)',
    note: 'Si llega a su límite, se usa el dictado del navegador.',
  },
  {
    label: 'Conversación',
    value:
      'gpt-oss-20b → gpt-oss-120b (Groq) → Gemini 3.5 Flash-Lite → Gemma 4 31B (OpenRouter :free)',
    note: 'Si un proveedor se agota o falla, pasa al siguiente.',
  },
  {
    label: 'Voz',
    value: 'speechSynthesis del navegador',
    note: 'Sin servidor ni costo.',
  },
];

export const ARCH_DECISIONS_TITLE = 'Decisiones técnicas';
export const ARCH_DECISIONS: readonly ArchStep[] = [
  {
    title: 'Nunca se paga',
    detail:
      'Presupuesto propio al ~80 % de cada cuota gratuita, reservado antes de cada llamada. La API no arranca si un modelo no está en la lista de gratuitos.',
  },
  {
    title: 'Falla con dignidad',
    detail:
      'Cuota agotada, error 429, caída o timeout: pasa al siguiente proveedor. Si se agotan todos, avisa y ofrece la charla de ejemplo.',
  },
  {
    title: 'Privacidad primero',
    detail:
      'Pide permiso antes de enviar nada. Guardar las frases es opcional y se borran a los 7 días. Sin cookies ni analítica.',
  },
  {
    title: 'Hecho para producción',
    detail:
      'TypeScript estricto, NestJS en capas con DTOs, tests unitarios y e2e, CI con escaneo de secretos y despliegue con Docker en Dokploy.',
  },
];

export const ARCH_STACK: readonly string[] = [
  'TypeScript',
  'NestJS',
  'Next.js',
  'PostgreSQL',
  'Prisma',
  'Docker',
];
export const ARCH_STACK_LABEL = 'Stack';

export const ARCH_REPO_LABEL = 'Ver código y README';
export const ARCH_CLOSE_CTA = 'Probar la demo';
export const ARCH_CLOSE_LABEL = 'Cerrar la vista técnica';

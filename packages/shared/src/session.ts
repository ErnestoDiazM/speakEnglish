import { z } from 'zod';
import type { Corrections } from './corrections';
import { LEVELS, type Level, type Scenario } from './scenario';

/** Header that carries the session token (lower case: that is how Node exposes it). */
export const SESSION_TOKEN_HEADER = 'x-session-token';

/** Most turns one session stores; the API answers 409 SESSION_FULL beyond it. */
export const MAX_SESSION_TURNS = 20;

export const MAX_SUMMARY_ACHIEVEMENTS = 3;
export const MAX_SUMMARY_RECURRING_ERRORS = 3;
export const MAX_SUMMARY_ERROR_EXAMPLES = 3;
export const MIN_SUMMARY_PRACTICE_PHRASES = 3;
export const MAX_SUMMARY_PRACTICE_PHRASES = 5;
export const MAX_SUMMARY_TEXT_CHARS = 200;
export const MAX_SUMMARY_PATTERN_CHARS = 80;

export const SUMMARY_SOURCES = ['llm', 'local'] as const;
export type SummarySource = (typeof SUMMARY_SOURCES)[number];

/** Body of POST /api/sessions. */
export interface CreateSessionRequest {
  scenario: Scenario;
  level: Level;
}

/** Body of a successful POST /api/sessions. The token is shown once and only its hash is stored. */
export interface CreateSessionResponse {
  sessionId: string;
  token: string;
}

const summaryText = z.string().trim().min(1).max(MAX_SUMMARY_TEXT_CHARS);

const ErrorExampleSchema = z.object({
  from: z.string().trim().max(MAX_SUMMARY_TEXT_CHARS),
  to: z.string().trim().max(MAX_SUMMARY_TEXT_CHARS),
});

const RecurringErrorSchema = z.object({
  /** Short name of the mistake, e.g. "Past tense of irregular verbs". */
  pattern: z.string().trim().min(1).max(MAX_SUMMARY_PATTERN_CHARS),
  /** One short sentence in simple Spanish. */
  explanation: summaryText,
  examples: z.array(ErrorExampleSchema).max(MAX_SUMMARY_ERROR_EXAMPLES),
});

const suggestedLevel = z.enum(LEVELS);

/**
 * Validates the JSON the model returns for the end-of-session summary. Anything out of bounds
 * invalidates the whole answer. `turns` and `adjustedTurns` are never asked of the model.
 */
export const SessionSummaryModelOutputSchema = z.object({
  /** 1-3 sentences in Spanish about what went well. */
  achievements: z.array(summaryText).min(1).max(MAX_SUMMARY_ACHIEVEMENTS),
  recurringErrors: z.array(RecurringErrorSchema).max(MAX_SUMMARY_RECURRING_ERRORS),
  /** 3-5 English sentences worth practising. */
  practicePhrases: z
    .array(summaryText)
    .min(MIN_SUMMARY_PRACTICE_PHRASES)
    .max(MAX_SUMMARY_PRACTICE_PHRASES),
  suggestedLevel: suggestedLevel.nullish().transform((level) => level ?? null),
});

export type SessionSummaryModelOutput = z.infer<typeof SessionSummaryModelOutputSchema>;

/**
 * Shape of a full summary (API response and cached JSON). Looser than the model output (a local
 * summary may have no phrases), so a cached value is validated with this before it is trusted.
 */
export const SessionSummarySchema = z.object({
  source: z.enum(SUMMARY_SOURCES),
  turns: z.number().int().min(0),
  adjustedTurns: z.number().int().min(0),
  achievements: z.array(summaryText).max(MAX_SUMMARY_ACHIEVEMENTS),
  recurringErrors: z.array(RecurringErrorSchema).max(MAX_SUMMARY_RECURRING_ERRORS),
  practicePhrases: z.array(summaryText).max(MAX_SUMMARY_PRACTICE_PHRASES),
  suggestedLevel: suggestedLevel.nullable(),
});

export type SessionSummary = z.infer<typeof SessionSummarySchema>;
export type RecurringError = SessionSummary['recurringErrors'][number];

const SPACES = /\s+/g;

function normalizeKey(text: string): string {
  return text.trim().replace(SPACES, ' ').toLowerCase();
}

function clip(text: string, maxChars: number): string {
  return text.trim().replace(SPACES, ' ').slice(0, maxChars);
}

function hasAdjustments(corrections: Corrections | null): corrections is Corrections {
  return corrections !== null && !corrections.isCorrect && corrections.changes.length > 0;
}

interface ErrorGroup {
  explanation: string;
  count: number;
  examples: { from: string; to: string }[];
}

/** Groups every change by its (normalized) explanation, keeping first-seen order for ties. */
function groupChanges(adjusted: readonly Corrections[]): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup>();
  for (const { changes } of adjusted) {
    for (const { from, to, explanation } of changes) {
      const key = normalizeKey(explanation);
      const group = groups.get(key) ?? { explanation, count: 0, examples: [] };
      group.count += 1;
      const example = {
        from: clip(from, MAX_SUMMARY_TEXT_CHARS),
        to: clip(to, MAX_SUMMARY_TEXT_CHARS),
      };
      const isNew = !group.examples.some((e) => e.from === example.from && e.to === example.to);
      if (isNew && group.examples.length < MAX_SUMMARY_ERROR_EXAMPLES) {
        group.examples.push(example);
      }
      groups.set(key, group);
    }
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

function toRecurringError({ explanation, examples }: ErrorGroup): RecurringError {
  const [first] = examples;
  const pattern = first ? `${first.from} → ${first.to}` : explanation;
  return {
    pattern: clip(pattern, MAX_SUMMARY_PATTERN_CHARS),
    explanation: clip(explanation, MAX_SUMMARY_TEXT_CHARS),
    examples,
  };
}

function practicePhrasesOf(adjusted: readonly Corrections[]): string[] {
  const phrases = adjusted
    .map(({ corrected }) => clip(corrected, MAX_SUMMARY_TEXT_CHARS))
    .filter((phrase) => phrase !== '');
  return [...new Set(phrases)].slice(0, MAX_SUMMARY_PRACTICE_PHRASES);
}

function achievementsOf(turns: number, adjustedTurns: number): string[] {
  if (turns === 0) {
    return [];
  }
  const cleanTurns = turns - adjustedTurns;
  const achievements = [
    `Practicaste ${turns} ${turns === 1 ? 'turno' : 'turnos'} de conversación.`,
  ];
  if (adjustedTurns === 0) {
    achievements.push('No necesitaste ninguna corrección: ¡muy buen trabajo!');
  } else if (cleanTurns > 0) {
    achievements.push(
      `${cleanTurns} ${cleanTurns === 1 ? 'turno salió' : 'turnos salieron'} sin ningún ajuste.`,
    );
  }
  return achievements;
}

/**
 * Summary computed without a model: one entry per stored turn (`null` = the model gave no
 * corrections). Pure and deterministic, used by the API as fallback and by the web as an instant
 * view. Recurring errors are the explanations that repeat most (ties keep first-seen order), so a
 * short session may list errors that appeared only once. Practice phrases are the corrected
 * sentences of the adjusted turns.
 */
export function summarizeCorrections(turns: readonly (Corrections | null)[]): SessionSummary {
  const adjusted = turns.filter(hasAdjustments);
  return {
    source: 'local',
    turns: turns.length,
    adjustedTurns: adjusted.length,
    achievements: achievementsOf(turns.length, adjusted.length),
    recurringErrors: groupChanges(adjusted)
      .slice(0, MAX_SUMMARY_RECURRING_ERRORS)
      .map(toRecurringError),
    practicePhrases: practicePhrasesOf(adjusted),
    suggestedLevel: null,
  };
}

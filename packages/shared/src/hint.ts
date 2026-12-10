import { z } from 'zod';
import type { ChatTurn } from './chat';
import type { Level, Scenario } from './scenario';

export const HINT_KINDS = ['next-idea', 'how-to-say'] as const;
export type HintKind = (typeof HINT_KINDS)[number];

export const MAX_HINT_QUERY_CHARS = 120;
export const MAX_HINT_SUGGESTION_CHARS = 200;
export const MAX_HINT_NOTE_CHARS = 160;

/** Body of POST /api/hint ("Si te trabas"). `query` is required for 'how-to-say' and forbidden otherwise. */
export interface HintRequest {
  scenario: Scenario;
  level: Level;
  history: ChatTurn[];
  kind: HintKind;
  /** Short Spanish phrase of what the learner wants to say. */
  query?: string;
}

/** Body of a successful POST /api/hint. */
export interface HintResponse {
  /** One English sentence the learner could say next. */
  suggestion: string;
  /** Optional short Spanish remark about a useful nuance. */
  note?: string;
}

/**
 * Validates the JSON the model returns. A missing, null or blank `note` means "no note"; anything
 * else out of bounds invalidates the whole answer.
 */
export const HintModelOutputSchema = z.object({
  suggestion: z.string().trim().min(1).max(MAX_HINT_SUGGESTION_CHARS),
  note: z
    .string()
    .trim()
    .max(MAX_HINT_NOTE_CHARS)
    .nullish()
    .transform((note) => (note ? note : undefined)),
});

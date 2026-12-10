import type { Corrections, Level, Scenario, SessionSummary } from '@speak/shared';

/** What authorizing a session returns: just what the services need, never the token hash. */
export interface SessionRecord {
  id: string;
  scenario: Scenario;
  level: Level;
  endedAt: Date | null;
  /** The cached summary (source "llm"), or null when absent or no longer valid. */
  summary: SessionSummary | null;
  turnCount: number;
}

export interface NewSession {
  tokenHash: string;
  scenario: Scenario;
  level: Level;
}

export interface NewTurn {
  userText: string;
  /** `null` = the model gave no usable corrections. */
  corrections: Corrections | null;
}

/** Outcome of appending a turn, decided under the session row lock. */
export type AppendTurnResult = 'saved' | 'closed' | 'full' | 'missing';

export interface TurnRecord extends NewTurn {
  position: number;
}

export interface CreatedSession {
  sessionId: string;
  token: string;
}

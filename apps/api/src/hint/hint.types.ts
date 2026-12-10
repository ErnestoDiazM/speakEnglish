import type { ChatTurn, HintKind, Level, Scenario } from '@speak/shared';

/** What the service needs, independent of the HTTP DTO. */
export interface HintInput {
  scenario: Scenario;
  level: Level;
  history: readonly ChatTurn[];
  kind: HintKind;
  /** Spanish phrase; present only for 'how-to-say'. */
  query?: string;
}

/** A validated suggestion produced by the model. */
export interface Hint {
  suggestion: string;
  note?: string;
}

import type { Corrections, Level, Scenario } from '@speak/shared';
import { USER_TAG_CLOSE, USER_TAG_OPEN } from '../../conversation/conversation.constants';
import { fenceText, sanitizeClientText } from '../../conversation/prompt-sanitizer';
import type { ChatMessage } from '../../llm/llm.types';
import {
  SUMMARY_CHANGE_CHARS,
  SUMMARY_MAX_CHANGES_PER_TURN,
  SUMMARY_MAX_INPUT_CHARS,
  SUMMARY_TURN_TEXT_CHARS,
} from '../sessions.constants';
import type { TurnRecord } from '../session.types';
import { buildSummarySystemPrompt, buildSummaryTask } from './prompts/summary-v1';

export interface SummaryInput {
  scenario: Scenario;
  level: Level;
  turns: readonly TurnRecord[];
}

/** Same saneado as every client text, on one line so a value cannot fake the block's own lines. */
function field(text: string, maxChars: number): string {
  return sanitizeClientText(text, maxChars).replace(/\s+/g, ' ');
}

function hasAdjustments(turn: TurnRecord): turn is TurnRecord & { corrections: Corrections } {
  return (
    turn.corrections !== null && !turn.corrections.isCorrect && turn.corrections.changes.length > 0
  );
}

/** Learner text and corrections of one turn: both are client-derived, so both go inside the fence. */
function turnBlock({
  position,
  userText,
  corrections,
}: TurnRecord & { corrections: Corrections }): string {
  const changes = corrections.changes
    .slice(0, SUMMARY_MAX_CHANGES_PER_TURN)
    .map(
      (change) =>
        `change: "${field(change.from, SUMMARY_CHANGE_CHARS)}" -> "${field(change.to, SUMMARY_CHANGE_CHARS)}" (${field(change.explanation, SUMMARY_CHANGE_CHARS)})`,
    );
  const body = [
    `turn ${position}`,
    `said: ${field(userText, SUMMARY_TURN_TEXT_CHARS)}`,
    ...changes,
  ];
  return fenceText(body.join('\n'), USER_TAG_OPEN, USER_TAG_CLOSE);
}

/** Blocks of the adjusted turns, in order, while they fit the input budget. */
function adjustedBlocks(turns: readonly TurnRecord[]): string[] {
  const blocks: string[] = [];
  let used = 0;
  for (const turn of turns.filter(hasAdjustments)) {
    const block = turnBlock(turn);
    if (used + block.length > SUMMARY_MAX_INPUT_CHARS) break;
    blocks.push(block);
    used += block.length;
  }
  return blocks;
}

/** system + the adjusted turns (fenced) and the task in one user message. The tutor's text is never sent. */
export function buildSummaryMessages({ scenario, level, turns }: SummaryInput): ChatMessage[] {
  const adjustedTurns = turns.filter(hasAdjustments).length;
  const data = adjustedBlocks(turns).join('\n');
  return [
    { role: 'system', content: buildSummarySystemPrompt(scenario, level) },
    { role: 'user', content: `${data}\n${buildSummaryTask(turns.length, adjustedTurns)}` },
  ];
}

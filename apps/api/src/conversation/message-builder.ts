import type { ChatTurn, Level, Scenario } from '@speak/shared';
import type { ChatMessage } from '../llm/llm.types';
import {
  MAX_HISTORY_TURN_CHARS,
  MAX_HISTORY_TURNS,
  MAX_USER_TEXT_CHARS,
  TUTOR_TAG_CLOSE,
  TUTOR_TAG_OPEN,
  USER_TAG_CLOSE,
  USER_TAG_OPEN,
} from './conversation.constants';
import { buildSystemPrompt } from './prompts/system';
import { stripInvisibleChars } from './text-clean';

export interface ConversationInput {
  scenario: Scenario;
  level: Level;
  history: readonly ChatTurn[];
  userText: string;
}

/** Delimiter and fence tags, matched tolerantly (case, inner spaces) so variants cannot slip through. */
const FAKE_FENCES: readonly RegExp[] = [
  /<<<\s*CORRECTIONS\s*>>>/gi,
  /<\s*\/?\s*learner_message\s*>/gi,
  /<\s*\/?\s*tutor_prev\s*>/gi,
];

/** Removes fakes until none is left, so nesting ("<<<CORRECTIONS<<<CORRECTIONS>>>>>>") cannot rebuild one. */
function removeFakeFences(text: string): string {
  let current = text;
  for (;;) {
    const next = FAKE_FENCES.reduce((acc, pattern) => acc.replace(pattern, ''), current);
    if (next === current) return current;
    current = next;
  }
}

/**
 * NFKC folds full-width homoglyphs (＜＜＜) into ASCII before matching; then fakes are removed,
 * the text trimmed and capped.
 */
function sanitize(text: string, maxChars: number): string {
  return removeFakeFences(stripInvisibleChars(text.normalize('NFKC')))
    .trim()
    .slice(0, maxChars);
}

function fence(text: string, open: string, close: string): string {
  return `${open}
${text}
${close}`;
}

function toMessage(turn: ChatTurn): ChatMessage {
  const text = sanitize(turn.text, MAX_HISTORY_TURN_CHARS);
  return turn.role === 'user'
    ? { role: 'user', content: fence(text, USER_TAG_OPEN, USER_TAG_CLOSE) }
    : { role: 'assistant', content: fence(text, TUTOR_TAG_OPEN, TUTOR_TAG_CLOSE) };
}

/** system + last MAX_HISTORY_TURNS turns + the new learner message, all client text fenced. */
export function buildMessages(input: ConversationInput): ChatMessage[] {
  return [
    { role: 'system', content: buildSystemPrompt(input.scenario, input.level) },
    ...input.history.slice(-MAX_HISTORY_TURNS).map(toMessage),
    {
      role: 'user',
      content: fence(sanitize(input.userText, MAX_USER_TEXT_CHARS), USER_TAG_OPEN, USER_TAG_CLOSE),
    },
  ];
}

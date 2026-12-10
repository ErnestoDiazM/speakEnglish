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
import { fenceText, sanitizeClientText } from './prompt-sanitizer';
import { buildSystemPrompt } from './prompts/system';

export interface ConversationInput {
  scenario: Scenario;
  level: Level;
  history: readonly ChatTurn[];
  userText: string;
}

/** A history turn as a fenced message; the client sends both roles, so both are untrusted. */
export function historyTurnToMessage(turn: ChatTurn): ChatMessage {
  const text = sanitizeClientText(turn.text, MAX_HISTORY_TURN_CHARS);
  return turn.role === 'user'
    ? { role: 'user', content: fenceText(text, USER_TAG_OPEN, USER_TAG_CLOSE) }
    : { role: 'assistant', content: fenceText(text, TUTOR_TAG_OPEN, TUTOR_TAG_CLOSE) };
}

/** system + last MAX_HISTORY_TURNS turns + the new learner message, all client text fenced. */
export function buildMessages(input: ConversationInput): ChatMessage[] {
  return [
    { role: 'system', content: buildSystemPrompt(input.scenario, input.level) },
    ...input.history.slice(-MAX_HISTORY_TURNS).map(historyTurnToMessage),
    {
      role: 'user',
      content: fenceText(
        sanitizeClientText(input.userText, MAX_USER_TEXT_CHARS),
        USER_TAG_OPEN,
        USER_TAG_CLOSE,
      ),
    },
  ];
}

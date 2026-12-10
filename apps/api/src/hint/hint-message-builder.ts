import { MAX_HINT_QUERY_CHARS } from '@speak/shared';
import { MAX_HISTORY_TURNS } from '../conversation/conversation.constants';
import { normalizeHistory } from '../conversation/history';
import { historyTurnToMessage } from '../conversation/message-builder';
import { fenceText, sanitizeClientText } from '../conversation/prompt-sanitizer';
import type { ChatMessage } from '../llm/llm.types';
import { REQUEST_TAG_CLOSE, REQUEST_TAG_OPEN } from './hint.constants';
import type { HintInput } from './hint.types';
import { buildHintSystemPrompt, HINT_TASKS } from './prompts/hint-v1';

/** Same saneado as every client text (NFKC, invisible chars, fake fences) with the query cap. */
export function sanitizeHintQuery(query: string): string {
  return sanitizeClientText(query, MAX_HINT_QUERY_CHARS);
}

function buildTaskMessage({ kind, query }: HintInput): ChatMessage {
  const task = HINT_TASKS[kind];
  if (kind === 'next-idea') {
    return { role: 'user', content: task };
  }
  const request = fenceText(sanitizeHintQuery(query ?? ''), REQUEST_TAG_OPEN, REQUEST_TAG_CLOSE);
  return { role: 'user', content: `${task}\n${request}` };
}

/** system + last MAX_HISTORY_TURNS (normalized) turns, all fenced + the task, with the query fenced. */
export function buildHintMessages(input: HintInput): ChatMessage[] {
  return [
    { role: 'system', content: buildHintSystemPrompt(input.scenario, input.level) },
    ...normalizeHistory(input.history).slice(-MAX_HISTORY_TURNS).map(historyTurnToMessage),
    buildTaskMessage(input),
  ];
}

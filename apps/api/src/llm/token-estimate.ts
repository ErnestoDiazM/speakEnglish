import type { ChatMessage } from './llm.types';

const CHARS_PER_TOKEN = 3; // conservative for English and Spanish: over-estimates a little
const TOKENS_PER_MESSAGE_OVERHEAD = 4;

/** Upper bound of the tokens a call can use: estimated prompt plus the full completion allowance. */
export function estimateTokens(messages: readonly ChatMessage[], maxTokens: number): number {
  const prompt = messages.reduce(
    (total, { content }) =>
      total + Math.ceil(content.length / CHARS_PER_TOKEN) + TOKENS_PER_MESSAGE_OVERHEAD,
    0,
  );
  return prompt + maxTokens;
}

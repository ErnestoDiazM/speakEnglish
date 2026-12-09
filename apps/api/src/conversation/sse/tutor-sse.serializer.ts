import type { TutorStreamEvent } from '@speak/shared';
import { QUOTA_EXHAUSTED_CODE, QUOTA_EXHAUSTED_MESSAGE } from '../../common/all-exceptions.filter';
import { AllProvidersExhaustedError } from '../../llm/llm.errors';

const INTERNAL_ERROR_CODE = 'INTERNAL_ERROR';
const INTERNAL_ERROR_MESSAGE = 'The tutor could not finish the reply. Please try again.';

/** Explicit wire payload per event type: internal objects never reach the client as is. */
function toPayload(event: TutorStreamEvent): Record<string, unknown> {
  switch (event.type) {
    case 'delta':
      return { text: event.text };
    case 'corrections':
      return { corrections: event.corrections };
    case 'done':
      return {};
    case 'error':
      return { code: event.code, message: event.message };
  }
}

/** One SSE frame: `event: <type>\ndata: <json>\n\n`. JSON is single-line, so data never splits. */
export function serializeSseEvent(event: TutorStreamEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(toPayload(event))}\n\n`;
}

/** Generic, client-safe error event: no provider names, stack traces or internal messages. */
export function toStreamErrorEvent(error: unknown): TutorStreamEvent {
  return error instanceof AllProvidersExhaustedError
    ? { type: 'error', code: QUOTA_EXHAUSTED_CODE, message: QUOTA_EXHAUSTED_MESSAGE }
    : { type: 'error', code: INTERNAL_ERROR_CODE, message: INTERNAL_ERROR_MESSAGE };
}

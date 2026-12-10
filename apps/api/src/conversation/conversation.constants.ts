/** Exact line the model must emit between the tutor reply and the corrections JSON. */
export const CORRECTIONS_DELIMITER = '<<<CORRECTIONS>>>';

/** Tags that fence untrusted learner text inside the prompt. */
export const USER_TAG_OPEN = '<learner_message>';
export const USER_TAG_CLOSE = '</learner_message>';
/** Fence for tutor turns of the history: the client sends them, so they are untrusted too. */
export const TUTOR_TAG_OPEN = '<tutor_prev>';
export const TUTOR_TAG_CLOSE = '</tutor_prev>';

/** Only the last N turns are sent as context (quota saving, ADR 0003). */
export const MAX_HISTORY_TURNS = 6;
/** Output cap per turn: 1-3 short sentences plus a small corrections JSON. */
export const MAX_OUTPUT_TOKENS = 350;
/**
 * Caps shared by the request DTO, the prompt builder and the web: defined once in @speak/shared
 * (MAX_REQUEST_HISTORY_TURNS is the most history turns the HTTP API accepts; the prompt only uses
 * the last MAX_HISTORY_TURNS).
 */
export {
  MAX_HISTORY_TURN_CHARS,
  MAX_REQUEST_HISTORY_TURNS,
  MAX_USER_TEXT_CHARS,
} from '@speak/shared';

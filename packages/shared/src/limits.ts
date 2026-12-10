/** Caps shared by the API (request validation, prompt builder) and the web (inputs, history sent). */

/** Longest learner message, in characters. */
export const MAX_USER_TEXT_CHARS = 500;
/** Most history turns the API accepts per request. */
export const MAX_REQUEST_HISTORY_TURNS = 12;
/** Longest history turn, in characters. */
export const MAX_HISTORY_TURN_CHARS = 600;

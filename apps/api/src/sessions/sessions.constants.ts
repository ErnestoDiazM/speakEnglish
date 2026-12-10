/** Longest token header accepted (a real token has 43 characters). */
export const MAX_SESSION_TOKEN_CHARS = 128;
/** Characters of base64url. */
export const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]+$/;

/** Shape check of an `X-Session-Token` header: base64url characters, bounded length. */
export function isValidSessionToken(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_SESSION_TOKEN_CHARS &&
    SESSION_TOKEN_PATTERN.test(value)
  );
}

/** Output cap of the summary call: the JSON is small but gpt-oss spends hidden reasoning tokens. */
export const SUMMARY_MAX_OUTPUT_TOKENS = 1200;
/** Low: the summary must stick to what the learner actually said. */
export const SUMMARY_TEMPERATURE = 0.2;
/** Most characters of the learner's text kept per turn in the summary prompt. */
export const SUMMARY_TURN_TEXT_CHARS = 200;
/** Most characters of each side of a change and of its explanation in the summary prompt. */
export const SUMMARY_CHANGE_CHARS = 80;
/** Most changes of one turn in the prompt. */
export const SUMMARY_MAX_CHANGES_PER_TURN = 3;
/** Cap on the turn data in the prompt (~1.5k tokens); later turns are left out. */
export const SUMMARY_MAX_INPUT_CHARS = 6_000;

/** Retention job cadence. */
export const RETENTION_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** Days of `quota_usage` kept: covers Gemini's day (America/Los_Angeles) lagging behind UTC. */
export const QUOTA_USAGE_RETENTION_DAYS = 3;

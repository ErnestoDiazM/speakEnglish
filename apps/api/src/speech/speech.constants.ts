/** Largest upload accepted. The frontend records opus at <= 64 kbps: 30 s is about 240 KB. */
export const MAX_AUDIO_BYTES = 512 * 1024;

/** Room above MAX_AUDIO_BYTES for the multipart boundaries and part headers. */
export const MULTIPART_OVERHEAD_BYTES = 16 * 1024;

/** Longest audio per turn (ADR 0003). It is also what is reserved from the AUDIO_SECONDS budget. */
export const MAX_AUDIO_SECONDS = 30;

/**
 * Durations up to this are accepted: encoders overshoot the client's 30 s timer slightly. Anything
 * longer is rejected with 422 AUDIO_TOO_LONG.
 */
export const MAX_ACCEPTED_AUDIO_SECONDS = 30.5;

/**
 * Groq bills at least 10 s per request. This is a conservative assumption taken from its public
 * pricing notes, not something this code can verify: it makes short clips cost 10 s of our budget.
 */
export const MIN_BILLED_AUDIO_SECONDS = 10;

/** Multipart field that carries the audio. */
export const AUDIO_FIELD = 'audio';

export const AUDIO_TOO_LONG_CODE = 'AUDIO_TOO_LONG';
export const NO_SPEECH_DETECTED_CODE = 'NO_SPEECH_DETECTED';
export const UNSUPPORTED_AUDIO_CODE = 'UNSUPPORTED_AUDIO';
export const CLIENT_DAILY_LIMIT_CODE = 'CLIENT_DAILY_LIMIT';

/** Largest upload accepted. The frontend records opus at 32 kbps: 30 s is about 120 KB. */
export const MAX_AUDIO_BYTES = 300 * 1024;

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

/**
 * Slowest bitrate a real recording is assumed to have (opus speech at its lowest setting). It turns
 * the byte cap into a ceiling on the duration of any accepted file, which bounds what a provider
 * report can bill. It is an assumption, not a measurement.
 */
export const MIN_PLAUSIBLE_AUDIO_BITRATE = 12_000;

/** Longest duration a file of MAX_AUDIO_BYTES can have at MIN_PLAUSIBLE_AUDIO_BITRATE (205 s). */
export const MAX_BILLED_AUDIO_SECONDS = Math.ceil(
  (MAX_AUDIO_BYTES * 8) / MIN_PLAUSIBLE_AUDIO_BITRATE,
);

/** Multipart field that carries the audio. */
export const AUDIO_FIELD = 'audio';

export const AUDIO_TOO_LONG_CODE = 'AUDIO_TOO_LONG';
export const NO_SPEECH_DETECTED_CODE = 'NO_SPEECH_DETECTED';
export const UNSUPPORTED_AUDIO_CODE = 'UNSUPPORTED_AUDIO';

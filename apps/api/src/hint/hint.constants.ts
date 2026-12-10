/** Fence for the learner's Spanish request ("how-to-say"): untrusted client text, i.e. data. */
export const REQUEST_TAG_OPEN = '<learner_request>';
export const REQUEST_TAG_CLOSE = '</learner_request>';

/** Output cap: one English sentence plus a short Spanish note as JSON, with room for hidden reasoning. */
export const HINT_MAX_OUTPUT_TOKENS = 160;
/** Moderate: varied but still sensible suggestions. */
export const HINT_TEMPERATURE = 0.6;

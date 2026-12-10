/** Body of a successful POST /api/transcribe. */
export interface TranscriptionResponse {
  /** What the learner said, as recognized by the model. Never empty. */
  text: string;
  /** Length of the audio as measured by the provider, or null if it did not report it. */
  durationSeconds: number | null;
}

import type { LlmProviderName } from '../llm/llm-providers';
import type { AudioFormat } from './audio-format';

/** A validated upload: the format comes from its magic bytes, never from the client's filename. */
export interface AudioUpload {
  buffer: Buffer;
  format: AudioFormat;
}

export interface ProviderTranscriptionRequest {
  model: string;
  audio: AudioUpload;
}

export interface ProviderTranscription {
  text: string;
  /** Audio length as reported by the provider; absent if it did not say. */
  durationSeconds?: number;
}

export interface SpeechToTextProvider {
  readonly name: LlmProviderName;
  /**
   * Throws ProviderRateLimitedError (429), ProviderRejectedInputError (400/413/415/422) or
   * ProviderUnavailableError (anything else).
   */
  transcribe(request: ProviderTranscriptionRequest): Promise<ProviderTranscription>;
}

/** What the service returns: text is never empty. */
export interface Transcription {
  text: string;
  durationSeconds: number | null;
}

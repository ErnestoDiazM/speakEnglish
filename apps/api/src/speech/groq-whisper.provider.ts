import OpenAI, { toFile } from 'openai';
import {
  ProviderRateLimitedError,
  ProviderRejectedInputError,
  ProviderUnavailableError,
} from '../llm/llm.errors';
import type { LlmProviderName } from '../llm/llm-providers';
import { parseRetryAfter } from '../llm/openai-compatible.provider';
import { AUDIO_FORMATS } from './audio-format';
import type {
  ProviderTranscription,
  ProviderTranscriptionRequest,
  SpeechToTextProvider,
} from './speech.types';

/**
 * Whisper invents short phrases ("Thank you.") on silent audio but flags those segments with a
 * high no_speech_prob. Segments above this are dropped; if none remain the text is empty and the
 * service answers NO_SPEECH_DETECTED.
 */
export const NO_SPEECH_PROB_THRESHOLD = 0.6;

interface WhisperSegment {
  text: string;
  no_speech_prob?: number;
}

/** Text of the segments that contain speech, or the plain text when segments are missing. */
export function spokenText(text: string, segments: readonly WhisperSegment[] | undefined): string {
  if (!segments || segments.length === 0) return text;
  return segments
    .filter((segment) => (segment.no_speech_prob ?? 0) <= NO_SPEECH_PROB_THRESHOLD)
    .map((segment) => segment.text)
    .join('');
}

/** The file itself was refused. Other 4xx (401, 403, 404...) say nothing about the audio. */
const REJECTED_INPUT_STATUSES: ReadonlySet<number> = new Set([400, 413, 415, 422]);

export interface GroqWhisperOptions {
  baseURL: string;
  apiKey: string;
  timeoutMs: number;
}

/** Speech-to-text through Groq's OpenAI-compatible `audio/transcriptions` endpoint. */
export class GroqWhisperProvider implements SpeechToTextProvider {
  readonly name: LlmProviderName = 'groq';
  private readonly client: OpenAI;

  constructor({ baseURL, apiKey, timeoutMs }: GroqWhisperOptions) {
    // Retries are the caller's decision (the browser falls back to its own recognizer).
    this.client = new OpenAI({ apiKey, baseURL, timeout: timeoutMs, maxRetries: 0 });
  }

  async transcribe({ model, audio }: ProviderTranscriptionRequest): Promise<ProviderTranscription> {
    const { mimeType, extension } = AUDIO_FORMATS[audio.format];
    try {
      const result = await this.client.audio.transcriptions.create({
        model,
        file: await toFile(audio.buffer, `audio.${extension}`, { type: mimeType }),
        language: 'en',
        response_format: 'verbose_json',
        temperature: 0,
      });
      return {
        text: spokenText(result.text, result.segments),
        ...(typeof result.duration === 'number' ? { durationSeconds: result.duration } : {}),
      };
    } catch (error) {
      throw this.toDomainError(error);
    }
  }

  private toDomainError(error: unknown): Error {
    if (error instanceof OpenAI.APIError && error.status === 429) {
      return new ProviderRateLimitedError(this.name, parseRetryAfter(error.headers));
    }
    if (error instanceof OpenAI.APIError && REJECTED_INPUT_STATUSES.has(error.status ?? 0)) {
      return new ProviderRejectedInputError(this.name, error.status ?? 0);
    }
    if (error instanceof OpenAI.APIError) {
      return new ProviderUnavailableError(this.name, `HTTP ${error.status ?? 'none'}`);
    }
    // Timeouts, aborts, DNS and socket failures. The message may echo request data: not forwarded.
    return new ProviderUnavailableError(this.name, error instanceof Error ? error.name : 'unknown');
  }
}

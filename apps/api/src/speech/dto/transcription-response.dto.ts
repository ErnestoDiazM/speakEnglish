import type { TranscriptionResponse } from '@speak/shared';
import type { Transcription } from '../speech.types';

export class TranscriptionResponseDto implements TranscriptionResponse {
  text!: string;
  durationSeconds!: number | null;

  static fromTranscription({ text, durationSeconds }: Transcription): TranscriptionResponseDto {
    const dto = new TranscriptionResponseDto();
    dto.text = text;
    dto.durationSeconds = durationSeconds;
    return dto;
  }
}

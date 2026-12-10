import type { HintResponse } from '@speak/shared';
import type { Hint } from '../hint.types';

export class HintResponseDto implements HintResponse {
  suggestion!: string;
  note?: string;

  static fromHint({ suggestion, note }: Hint): HintResponseDto {
    const dto = new HintResponseDto();
    dto.suggestion = suggestion;
    if (note) dto.note = note;
    return dto;
  }
}

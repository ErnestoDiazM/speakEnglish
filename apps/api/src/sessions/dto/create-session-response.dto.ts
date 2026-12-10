import type { CreateSessionResponse } from '@speak/shared';
import type { CreatedSession } from '../session.types';

export class CreateSessionResponseDto implements CreateSessionResponse {
  sessionId!: string;
  token!: string;

  static fromCreated({ sessionId, token }: CreatedSession): CreateSessionResponseDto {
    const dto = new CreateSessionResponseDto();
    dto.sessionId = sessionId;
    dto.token = token;
    return dto;
  }
}

import {
  LEVELS,
  SCENARIOS,
  type ChatRole,
  type ChatTurn,
  type Level,
  type Scenario,
} from '@speak/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  MAX_HISTORY_TURN_CHARS,
  MAX_REQUEST_HISTORY_TURNS,
  MAX_USER_TEXT_CHARS,
} from '../conversation.constants';
import { cleanText } from '../text-clean';

const CHAT_ROLES: readonly ChatRole[] = ['user', 'tutor'];

export class ChatTurnDto implements ChatTurn {
  @IsIn(CHAT_ROLES)
  role!: ChatRole;

  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_HISTORY_TURN_CHARS)
  text!: string;
}

export class ChatRequestDto {
  /**
   * Session created with POST /api/sessions; the token travels in the X-Session-Token header.
   * Optional: without both, the turn is answered but not stored (ADR 0006).
   */
  @IsOptional()
  @IsUUID('4')
  sessionId?: string;

  @IsIn(SCENARIOS)
  scenario!: Scenario;

  @IsIn(LEVELS)
  level!: Level;

  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_USER_TEXT_CHARS)
  userText!: string;

  @IsArray()
  @ArrayMaxSize(MAX_REQUEST_HISTORY_TURNS)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  history!: ChatTurnDto[];
}

import {
  HINT_KINDS,
  LEVELS,
  MAX_HINT_QUERY_CHARS,
  SCENARIOS,
  type HintKind,
  type HintRequest,
  type Level,
  type Scenario,
} from '@speak/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { MAX_REQUEST_HISTORY_TURNS } from '../../conversation/conversation.constants';
import { ChatTurnDto } from '../../conversation/dto/chat-request.dto';
import { cleanText } from '../../conversation/text-clean';

/** `query` is a non-empty string up to the cap for 'how-to-say' and must be absent for 'next-idea'. */
@ValidatorConstraint({ name: 'hintQuery', async: false })
class HintQueryConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, { object }: ValidationArguments): boolean {
    const { kind } = object as HintRequestDto;
    if (kind !== 'how-to-say') {
      return value === undefined;
    }
    return typeof value === 'string' && value !== '' && value.length <= MAX_HINT_QUERY_CHARS;
  }

  defaultMessage(): string {
    return `query is required (1-${MAX_HINT_QUERY_CHARS} characters) for kind how-to-say and not allowed for next-idea`;
  }
}

export class HintRequestDto implements HintRequest {
  @IsIn(SCENARIOS)
  scenario!: Scenario;

  @IsIn(LEVELS)
  level!: Level;

  @IsIn(HINT_KINDS)
  kind!: HintKind;

  @IsArray()
  @ArrayMaxSize(MAX_REQUEST_HISTORY_TURNS)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  history!: ChatTurnDto[];

  @Transform(cleanText)
  @Validate(HintQueryConstraint)
  query?: string;
}

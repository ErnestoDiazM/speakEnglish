import {
  LEVELS,
  SCENARIOS,
  type CreateSessionRequest,
  type Level,
  type Scenario,
} from '@speak/shared';
import { IsIn } from 'class-validator';

export class CreateSessionRequestDto implements CreateSessionRequest {
  @IsIn(SCENARIOS)
  scenario!: Scenario;

  @IsIn(LEVELS)
  level!: Level;
}

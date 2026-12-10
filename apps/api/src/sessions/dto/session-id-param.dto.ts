import { IsUUID } from 'class-validator';

/** `:id` of /api/sessions/:id/...; ids are v4 UUIDs. */
export class SessionIdParamDto {
  @IsUUID('4')
  id!: string;
}

import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { SESSION_TOKEN_HEADER } from '@speak/shared';
import type { Request } from 'express';

/** Raw `X-Session-Token` header (or undefined); pair it with SessionTokenPipe to validate it. */
export const SessionTokenHeader = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | string[] | undefined =>
    context.switchToHttp().getRequest<Request>().headers[SESSION_TOKEN_HEADER],
);

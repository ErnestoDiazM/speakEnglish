import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ErrorResponse } from '@speak/shared';
import type { Request, Response } from 'express';
import { AllProvidersExhaustedError } from '../llm/llm.errors';
import { REQUEST_ID_HEADER } from './request-id.middleware';

const INTERNAL_ERROR_MESSAGE = 'Internal server error';
const QUOTA_EXHAUSTED_CODE = 'QUOTA_EXHAUSTED';
const QUOTA_EXHAUSTED_MESSAGE = "Today's free quota is used up. Please try again later.";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const statusCode = this.resolveStatus(exception);
    if (response.headersSent) {
      this.logger.error(`headers already sent, ending response: ${this.describe(exception)}`);
      response.end();
      return;
    }
    if (exception instanceof AllProvidersExhaustedError) {
      response.setHeader('Retry-After', String(exception.retryAfter));
    }
    const body: ErrorResponse = {
      statusCode,
      code: this.resolveCode(exception, statusCode),
      message: this.resolveMessage(exception),
      requestId: String(request.headers[REQUEST_ID_HEADER] ?? ''),
    };

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(`${body.requestId} ${this.describe(exception)}`);
    }
    response.status(statusCode).json(body);
  }

  /** Name, code and message only: never `meta` (Prisma puts query parameters, i.e. user data, there). */
  private describe(exception: unknown): string {
    if (!(exception instanceof Error)) {
      return 'non-error exception';
    }
    const code = (exception as { code?: unknown }).code;
    const codePart = typeof code === 'string' ? ` code=${code}` : '';
    return `${exception.name}${codePart}: ${exception.message}`;
  }

  private resolveStatus(exception: unknown): number {
    if (exception instanceof AllProvidersExhaustedError) {
      return HttpStatus.TOO_MANY_REQUESTS;
    }
    return exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private resolveCode(exception: unknown, statusCode: number): string {
    return exception instanceof AllProvidersExhaustedError
      ? QUOTA_EXHAUSTED_CODE
      : (HttpStatus[statusCode] ?? 'ERROR');
  }

  private resolveMessage(exception: unknown): string {
    if (exception instanceof AllProvidersExhaustedError) {
      return QUOTA_EXHAUSTED_MESSAGE;
    }
    if (!(exception instanceof HttpException)) {
      return INTERNAL_ERROR_MESSAGE;
    }
    const payload = exception.getResponse();
    if (typeof payload === 'string') {
      return payload;
    }
    const message = (payload as { message?: string | string[] }).message;
    return Array.isArray(message) ? message.join('; ') : (message ?? exception.message);
  }
}

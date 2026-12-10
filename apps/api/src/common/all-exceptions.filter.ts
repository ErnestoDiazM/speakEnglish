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
import { CodedHttpException } from './coded-http.exception';
import { RetryAfterHttpException } from './retry-after-http.exception';
import { describeError } from './safe-error-description';
import { REQUEST_ID_HEADER } from './request-id.middleware';

const INTERNAL_ERROR_MESSAGE = 'Internal server error';
export const QUOTA_EXHAUSTED_CODE = 'QUOTA_EXHAUSTED';
export const QUOTA_EXHAUSTED_MESSAGE = "Today's free quota is used up. Please try again later.";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const statusCode = this.resolveStatus(exception);
    if (response.headersSent) {
      this.logger.error(`headers already sent, ending response: ${describeError(exception)}`);
      response.end();
      return;
    }
    if (
      exception instanceof AllProvidersExhaustedError ||
      exception instanceof RetryAfterHttpException
    ) {
      response.setHeader('Retry-After', String(exception.retryAfter));
    }
    const body: ErrorResponse = {
      statusCode,
      code: this.resolveCode(exception, statusCode),
      message: this.resolveMessage(exception),
      requestId: String(request.headers[REQUEST_ID_HEADER] ?? ''),
    };

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(`${body.requestId} ${describeError(exception)}`);
    }
    response.status(statusCode).json(body);
  }

  private resolveStatus(exception: unknown): number {
    if (exception instanceof AllProvidersExhaustedError) {
      return HttpStatus.TOO_MANY_REQUESTS;
    }
    if (exception instanceof HttpException) {
      return exception.getStatus();
    }
    return this.clientErrorStatus(exception) ?? HttpStatus.INTERNAL_SERVER_ERROR;
  }

  /**
   * Middleware errors (body-parser's 413 for an oversized body, 400 for malformed JSON) are not
   * HttpExceptions: they are http-errors objects flagged `expose` with a 4xx `status`.
   */
  private clientErrorStatus(exception: unknown): number | undefined {
    const { status, expose } = (exception ?? {}) as { status?: unknown; expose?: unknown };
    const isClientError = typeof status === 'number' && status >= 400 && status < 500;
    return isClientError && expose === true ? status : undefined;
  }

  private resolveCode(exception: unknown, statusCode: number): string {
    if (exception instanceof AllProvidersExhaustedError) {
      return QUOTA_EXHAUSTED_CODE;
    }
    if (exception instanceof CodedHttpException) {
      return exception.code;
    }
    return HttpStatus[statusCode] ?? 'ERROR';
  }

  private resolveMessage(exception: unknown): string {
    if (exception instanceof AllProvidersExhaustedError) {
      return QUOTA_EXHAUSTED_MESSAGE;
    }
    if (!(exception instanceof HttpException)) {
      return this.clientErrorStatus(exception) && exception instanceof Error
        ? exception.message
        : INTERNAL_ERROR_MESSAGE;
    }
    const payload = exception.getResponse();
    if (typeof payload === 'string') {
      return payload;
    }
    const message = (payload as { message?: string | string[] }).message;
    return Array.isArray(message) ? message.join('; ') : (message ?? exception.message);
  }
}

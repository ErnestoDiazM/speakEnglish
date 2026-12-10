import {
  BadRequestException,
  type ArgumentsHost,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AllProvidersExhaustedError } from '../llm/llm.errors';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { CodedHttpException } from './coded-http.exception';
import { RetryAfterHttpException } from './retry-after-http.exception';

function buildHost(headersSent = false): {
  host: ArgumentsHost;
  status: jest.Mock;
  json: jest.Mock;
  setHeader: jest.Mock;
  end: jest.Mock;
} {
  const end = jest.fn();
  const setHeader = jest.fn();
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ headers: { 'x-request-id': 'req-1' } }),
      getResponse: () => ({ status, setHeader, end, headersSent }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json, setHeader, end };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('uses the status and string message of an HttpException', () => {
    const { host, status, json } = buildHost();

    filter.catch(new NotFoundException('Nothing here'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Nothing here',
      requestId: 'req-1',
    });
  });

  it('uses the own code of a CodedHttpException', () => {
    const { host, status, json } = buildHost();

    filter.catch(
      new CodedHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'AUDIO_TOO_LONG', 'Too long'),
      host,
    );

    expect(status).toHaveBeenCalledWith(422);
    expect(json).toHaveBeenCalledWith({
      statusCode: 422,
      code: 'AUDIO_TOO_LONG',
      message: 'Too long',
      requestId: 'req-1',
    });
  });

  it('joins an array of validation messages', () => {
    const { host, json } = buildHost();

    filter.catch(new BadRequestException(['a must be a string', 'b must be an int']), host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        code: 'BAD_REQUEST',
        message: 'a must be a string; b must be an int',
      }),
    );
  });

  it('hides the details of unexpected errors behind a generic 500', () => {
    const { host, status, json } = buildHost();

    filter.catch(new Error('secret db password leaked'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
      requestId: 'req-1',
    });
  });

  it('maps AllProvidersExhaustedError to 429 QUOTA_EXHAUSTED with Retry-After', () => {
    const { host, status, json, setHeader } = buildHost();

    filter.catch(new AllProvidersExhaustedError(120), host);

    expect(status).toHaveBeenCalledWith(429);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '120');
    expect(json).toHaveBeenCalledWith({
      statusCode: 429,
      code: 'QUOTA_EXHAUSTED',
      message: expect.stringContaining('quota'),
      requestId: 'req-1',
    });
  });

  it('answers a RetryAfterHttpException with its status, code and Retry-After', () => {
    const { host, status, json, setHeader } = buildHost();

    filter.catch(
      new RetryAfterHttpException(HttpStatus.TOO_MANY_REQUESTS, 'CLIENT_DAILY_LIMIT', 'Limit', 900),
      host,
    );

    expect(status).toHaveBeenCalledWith(429);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '900');
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 429, code: 'CLIENT_DAILY_LIMIT', message: 'Limit' }),
    );
  });

  it('ends the response without writing JSON when headers were already sent', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { host, status, json, end } = buildHost(true);

    filter.catch(new Error('boom'), host);

    expect(end).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('logs only name and code of a Prisma error, never its message or meta', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { host } = buildHost();
    const prismaLike = Object.assign(new Error('Unique constraint failed'), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
      meta: { target: 'secret@example.com' },
    });

    filter.catch(prismaLike, host);

    const logged = String(error.mock.calls[0]?.[0]);
    expect(logged).toContain('PrismaClientKnownRequestError code=P2002');
    expect(logged).not.toContain('Unique constraint failed');
    expect(logged).not.toContain('secret@example.com');
    error.mockRestore();
  });
});

describe('AllExceptionsFilter with middleware (http-errors) exceptions', () => {
  const filter = new AllExceptionsFilter();

  it('maps an exposed 4xx error such as body-parser 413 to its status and code', () => {
    const { host, status, json } = buildHost();
    const tooLarge = Object.assign(new Error('request entity too large'), {
      status: 413,
      expose: true,
    });

    filter.catch(tooLarge, host);

    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' }),
    );
  });

  it('keeps answering 500 for unexposed errors that carry a status', () => {
    const { host, status, json } = buildHost();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    filter.catch(Object.assign(new Error('internal'), { status: 400 }), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Internal server error' }),
    );
  });
});

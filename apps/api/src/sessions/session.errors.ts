import { HttpStatus } from '@nestjs/common';
import { CodedHttpException } from '../common/coded-http.exception';

export const SESSION_NOT_FOUND_CODE = 'SESSION_NOT_FOUND';
export const SESSION_CLOSED_CODE = 'SESSION_CLOSED';
export const SESSION_FULL_CODE = 'SESSION_FULL';
export const SESSION_EMPTY_CODE = 'SESSION_EMPTY';

export const INVALID_SESSION_CREDENTIALS_CODE = 'INVALID_SESSION_CREDENTIALS';

/** Session id and token travel as a pair: only one of them, or a malformed token, is a client bug. */
export function invalidSessionCredentials(): CodedHttpException {
  return new CodedHttpException(
    HttpStatus.BAD_REQUEST,
    INVALID_SESSION_CREDENTIALS_CODE,
    'Send both sessionId and a valid X-Session-Token header, or neither.',
  );
}

/** Same answer for an unknown id and a wrong token: nothing reveals which sessions exist. */
export function sessionNotFound(): CodedHttpException {
  return new CodedHttpException(HttpStatus.NOT_FOUND, SESSION_NOT_FOUND_CODE, 'Session not found');
}

export function sessionClosed(): CodedHttpException {
  return new CodedHttpException(
    HttpStatus.CONFLICT,
    SESSION_CLOSED_CODE,
    'This session is already closed. Start a new one to keep practising.',
  );
}

export function sessionFull(): CodedHttpException {
  return new CodedHttpException(
    HttpStatus.CONFLICT,
    SESSION_FULL_CODE,
    'This session reached its turn limit. Finish it and start a new one.',
  );
}

export function sessionEmpty(): CodedHttpException {
  return new CodedHttpException(
    HttpStatus.CONFLICT,
    SESSION_EMPTY_CODE,
    'This session has no turns to summarize yet.',
  );
}

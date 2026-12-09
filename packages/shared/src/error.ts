export interface ErrorResponse {
  statusCode: number;
  /** Stable machine-readable code, e.g. BAD_REQUEST. */
  code: string;
  message: string;
  requestId: string;
}

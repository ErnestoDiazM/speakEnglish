export interface HealthResponse {
  status: 'ok';
  /** Process uptime in seconds. */
  uptime: number;
  /** ISO 8601 timestamp. */
  timestamp: string;
}

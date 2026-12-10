import {
  SESSION_TOKEN_HEADER,
  SessionSummarySchema,
  type CreateSessionRequest,
  type SessionSummary,
} from '@speak/shared';
import type { SessionCredentials } from './chat';
import { ApiError } from './errors';
import { apiRequest, postJson, type ApiDeps } from './http';

const sessionPath = (sessionId: string): string => `/api/sessions/${encodeURIComponent(sessionId)}`;

const tokenHeader = (token: string): Record<string, string> => ({ [SESSION_TOKEN_HEADER]: token });

const isString = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** POST /api/sessions. Sin cookies: la identidad es el token, que solo se devuelve esta vez. */
export async function createSession(
  request: CreateSessionRequest,
  signal?: AbortSignal,
  deps?: ApiDeps,
): Promise<SessionCredentials> {
  const response = await postJson('/api/sessions', request, signal, deps);
  const body: unknown = await response.json().catch(() => null);
  const { sessionId, token } = (body ?? {}) as Partial<Record<keyof SessionCredentials, unknown>>;
  if (!isString(sessionId) || !isString(token)) throw new ApiError(502, 'INVALID_RESPONSE');
  return { sessionId, token };
}

/** POST /api/sessions/:id/summary. La respuesta se valida con el esquema compartido. */
export async function requestSummary(
  session: SessionCredentials,
  signal?: AbortSignal,
  deps?: ApiDeps,
): Promise<SessionSummary> {
  const response = await apiRequest(
    `${sessionPath(session.sessionId)}/summary`,
    { method: 'POST', headers: tokenHeader(session.token), signal },
    deps,
  );
  const parsed = SessionSummarySchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ApiError(502, 'INVALID_RESPONSE');
  return parsed.data;
}

/** Espera antes del único reintento del resumen cuando la API dice que hay otra petición en vuelo. */
export const SUMMARY_RETRY_DELAY_MS = 1500;

const wait = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)), {
      once: true,
    });
  });

/**
 * Pide el resumen y lo reintenta una sola vez si la API responde 429 TOO_MANY_REQUESTS: al pulsar
 * "Terminar" con un stream recién abortado, el servidor puede no haber liberado aún el cupo.
 */
export async function requestSummaryWithRetry(
  session: SessionCredentials,
  signal?: AbortSignal,
  deps?: ApiDeps,
  delayMs: number = SUMMARY_RETRY_DELAY_MS,
): Promise<SessionSummary> {
  try {
    return await requestSummary(session, signal, deps);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'TOO_MANY_REQUESTS') throw error;
    await wait(delayMs, signal);
    return requestSummary(session, signal, deps);
  }
}

/**
 * DELETE /api/sessions/:id. Un 404 (ya borrada o caducada) cuenta como borrada: el objetivo del
 * alumno, que no quede nada guardado, ya se cumplio.
 */
export async function deleteSession(
  session: SessionCredentials,
  signal?: AbortSignal,
  deps?: ApiDeps,
): Promise<void> {
  try {
    await apiRequest(
      sessionPath(session.sessionId),
      { method: 'DELETE', headers: tokenHeader(session.token), signal },
      deps,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return;
    throw error;
  }
}

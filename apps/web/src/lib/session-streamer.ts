import type { CreateSessionRequest } from '@speak/shared';
import type { ChatRequest, SessionCredentials, TutorStreamer, WebTutorEvent } from './api/chat';
import { ApiError } from './api/errors';

interface SessionStreamerDeps {
  create: (request: CreateSessionRequest, signal: AbortSignal) => Promise<SessionCredentials>;
  stream: (
    request: ChatRequest,
    session: SessionCredentials | null,
    signal: AbortSignal,
  ) => AsyncIterable<WebTutorEvent>;
  /** Borra la sesion en el servidor (DELETE con su token). */
  remove: (session: SessionCredentials) => Promise<void>;
}

export interface SessionStreamer {
  /** Fuente de eventos para `useTutorChat`: crea la sesion al primer envio y la reutiliza. */
  stream: TutorStreamer;
  /** Credenciales de la sesion viva, o null si aun no hay (o se descarto). */
  credentials: () => SessionCredentials | null;
  /**
   * Olvida la sesion (reinicio, borrado). El siguiente envio crea una nueva.
   * Con `deleteRemote` pide ademas borrarla en el servidor, sin esperar y sin lanzar si falla:
   * sin eso el texto del alumno quedaria guardado sin que nadie tenga el token.
   */
  discard: (options?: { deleteRemote?: boolean }) => void;
}

/** La sesion dejo de servir en el servidor: hay que olvidarla para que el proximo envio cree otra. */
const isDeadSession = (error: unknown): error is ApiError =>
  error instanceof ApiError &&
  (error.code === 'SESSION_NOT_FOUND' || error.code === 'SESSION_CLOSED');

interface SessionStreamerOptions {
  /**
   * El alumno activo guardar sus frases. Con `false` nunca se crea sesion: cada peticion va con
   * `session = null` y el servidor responde sin registrar nada.
   */
  persist: boolean;
}

/**
 * Sesion perezosa en memoria (nunca en storage) alrededor del chat en vivo.
 *
 * - Con `persist = false` no hay sesion en ningun momento (ver SessionStreamerOptions).
 * - Se crea en el primer envio real, con el escenario y nivel de esa peticion.
 * - Si una sesion que ya existia responde SESSION_NOT_FOUND antes de emitir nada (p. ej. caduco),
 *   se crea otra y se reintenta una sola vez con la misma peticion: el texto del alumno no se pierde.
 *   Una sesion recien creada que da 404 no se reintenta (seria un bucle).
 * - Tras SESSION_NOT_FOUND o SESSION_CLOSED definitivos se descarta, y el "Reintentar" de la UI
 *   abre una sesion nueva.
 */
export function createSessionStreamer(
  deps: SessionStreamerDeps,
  { persist }: SessionStreamerOptions,
): SessionStreamer {
  let current: SessionCredentials | null = null;

  async function* stream(
    request: ChatRequest,
    signal: AbortSignal,
  ): AsyncGenerator<WebTutorEvent, void, void> {
    if (!persist) {
      yield* deps.stream(request, null, signal);
      return;
    }
    let retried = false;
    for (;;) {
      const reused = current !== null;
      const session: SessionCredentials =
        current ??
        (await deps.create({ scenario: request.scenario, level: request.level }, signal));
      current = session;
      let emitted = false;
      try {
        for await (const event of deps.stream(request, session, signal)) {
          emitted = true;
          yield event;
        }
        return;
      } catch (error) {
        if (!isDeadSession(error)) throw error;
        // Solo se descarta si nadie la cambio mientras tanto (reinicio durante el vuelo).
        if (current === session) current = null;
        const canRetry = error.code === 'SESSION_NOT_FOUND' && reused && !emitted && !retried;
        if (!canRetry) throw error;
        retried = true;
      }
    }
  }

  return {
    stream,
    credentials: () => current,
    discard: ({ deleteRemote = false } = {}) => {
      const session = current;
      current = null;
      if (deleteRemote && session) {
        try {
          deps.remove(session).catch(() => undefined);
        } catch {
          // Borrado de mejor esfuerzo: nunca debe romper el reinicio.
        }
      }
    },
  };
}

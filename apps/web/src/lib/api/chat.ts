import {
  CorrectionsSchema,
  SESSION_TOKEN_HEADER,
  type ChatTurn,
  type Level,
  type Scenario,
  type TutorStreamEvent,
} from '@speak/shared';
import { ApiError, isAbortError } from './errors';
import { postJson, type ApiDeps } from './http';
import { createSseParser, type SseMessage } from './sse';

/**
 * Eventos que consume la web. Igual que TutorStreamEvent salvo `error`: el `message` del servidor
 * nunca se propaga (la UI usa su propio texto por `code`), asi no puede llegar a pantalla.
 */
export type WebTutorEvent =
  Exclude<TutorStreamEvent, { type: 'error' }> | { type: 'error'; code: string };

export interface ChatRequest {
  scenario: Scenario;
  level: Level;
  history: ChatTurn[];
  userText: string;
}

/** Credenciales de la sesion: el token solo vive en memoria y viaja en una cabecera. */
export interface SessionCredentials {
  sessionId: string;
  token: string;
}

/** Una fuente de eventos del tutor: la API real o el guion local del modo demo. */
export type TutorStreamer = (
  request: ChatRequest,
  signal: AbortSignal,
) => AsyncIterable<WebTutorEvent>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Valida un evento SSE. Evento desconocido o malformado -> null (se ignora). */
export function parseTutorEvent(message: SseMessage): WebTutorEvent | null {
  let payload: unknown;
  try {
    payload = JSON.parse(message.data || '{}');
  } catch {
    return null;
  }
  if (!isRecord(payload)) return null;

  switch (message.event) {
    case 'delta':
      return typeof payload.text === 'string' ? { type: 'delta', text: payload.text } : null;
    case 'corrections': {
      if (payload.corrections === null) return { type: 'corrections', corrections: null };
      const parsed = CorrectionsSchema.safeParse(payload.corrections);
      return parsed.success ? { type: 'corrections', corrections: parsed.data } : null;
    }
    case 'done':
      return { type: 'done' };
    case 'error':
      return typeof payload.code === 'string' ? { type: 'error', code: payload.code } : null;
    default:
      return null;
  }
}

/**
 * POST /api/chat y lectura del stream SSE. La sesion va en el cuerpo (`sessionId`) y el token en
 * la cabecera X-Session-Token. Con `session = null` (el alumno no activo guardar sus frases) no
 * se envia ni lo uno ni lo otro: la API responde sin registrar nada. Un fallo antes del primer evento lanza ApiError
 * (HTTP 4xx/5xx); un corte despues lanza ApiError STREAM_INTERRUPTED. El `error` event del
 * servidor se entrega como evento. Termina tras `done` o `error`.
 */
export async function* streamChat(
  request: ChatRequest,
  session: SessionCredentials | null,
  signal: AbortSignal,
  deps?: ApiDeps,
): AsyncGenerator<WebTutorEvent, void, void> {
  const response = await postJson(
    '/api/chat',
    session ? { ...request, sessionId: session.sessionId } : request,
    signal,
    deps,
    session
      ? { Accept: 'text/event-stream', [SESSION_TOKEN_HEADER]: session.token }
      : { Accept: 'text/event-stream' },
  );
  if (!response.body) throw new ApiError(0, 'STREAM_INTERRUPTED');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser();
  try {
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (error) {
        throw isAbortError(error) ? error : new ApiError(0, 'STREAM_INTERRUPTED');
      }
      if (chunk.done) throw new ApiError(0, 'STREAM_INTERRUPTED');
      for (const message of parser.push(decoder.decode(chunk.value, { stream: true }))) {
        const event = parseTutorEvent(message);
        if (!event) continue;
        yield event;
        if (event.type === 'done' || event.type === 'error') return;
      }
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

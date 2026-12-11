import { MAX_SESSION_TURNS, type ErrorResponse } from '@speak/shared';
import { formatWait } from '../format';

/** Segundos de espera por defecto cuando un 429 no trae Retry-After legible. */
const DEFAULT_COOLDOWN_SECONDS = 15;

/**
 * Error de la API o de la red. `status` 0 = no hubo respuesta HTTP. Nunca se muestra su
 * `serverMessage`: la UI usa su propio mapa de codigos (describeError).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds: number | null;

  constructor(status: number, code: string, retryAfterSeconds: number | null = null) {
    super(`API ${status} ${code}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  static async fromResponse(response: Response, now = Date.now()): Promise<ApiError> {
    let code = `HTTP_${response.status}`;
    try {
      const body = (await response.json()) as Partial<ErrorResponse> | null;
      if (body && typeof body.code === 'string' && body.code) code = body.code;
    } catch {
      // Cuerpo vacio o no JSON: se queda el codigo por estado.
    }
    return new ApiError(
      response.status,
      code,
      parseRetryAfter(response.headers.get('Retry-After'), now),
    );
  }
}

export const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'AbortError';

/** Retry-After en segundos enteros o fecha HTTP -> segundos restantes (>= 0), o null. */
export function parseRetryAfter(value: string | null | undefined, now = Date.now()): number | null {
  const text = value?.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text);
  const date = Date.parse(text);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

type ErrorSurface = 'chat' | 'transcribe' | 'hint' | 'session';

type ErrorKind =
  | 'quota'
  | 'client-limit'
  | 'rate-limit'
  | 'audio-too-large'
  | 'audio-unsupported'
  | 'audio-too-long'
  | 'no-speech'
  | 'hint-unavailable'
  | 'session-expired'
  | 'session-closed'
  | 'session-full'
  | 'session-empty'
  | 'mic-denied'
  | 'mic-unavailable'
  | 'mic-silent'
  | 'transcribe-fallback'
  | 'network'
  | 'unknown';

/** Accion que ofrece el aviso; la etiqueta la decide el componente. */
export type ErrorAction = 'retry' | 'demo' | 'write' | 'record' | 'dismiss' | 'finish';

export interface UiError {
  kind: ErrorKind;
  message: string;
  /** Segundos hasta poder reintentar, si se conocen (o el valor por defecto del rate limit). */
  retryAfterSeconds: number | null;
  action: ErrorAction;
  /** 'alert' bloquea o requiere atencion; 'status' es informativo o lleva cuenta atras. */
  tone: 'alert' | 'status';
}

interface DescribeOptions {
  now?: number;
  timeZone?: string;
}

function kindOf(error: ApiError): ErrorKind {
  switch (error.code) {
    case 'QUOTA_EXHAUSTED':
      return 'quota';
    case 'CLIENT_DAILY_LIMIT':
      return 'client-limit';
    case 'TOO_MANY_REQUESTS':
      return 'rate-limit';
    case 'AUDIO_TOO_LONG':
      return 'audio-too-long';
    case 'NO_SPEECH_DETECTED':
      return 'no-speech';
    case 'UNSUPPORTED_AUDIO':
      return 'audio-unsupported';
    case 'PAYLOAD_TOO_LARGE':
      return 'audio-too-large';
    case 'HINT_UNAVAILABLE':
      return 'hint-unavailable';
    case 'SESSION_NOT_FOUND':
      return 'session-expired';
    case 'SESSION_CLOSED':
      return 'session-closed';
    case 'SESSION_FULL':
      return 'session-full';
    case 'SESSION_EMPTY':
      return 'session-empty';
  }
  if (error.status === 413) return 'audio-too-large';
  if (error.status === 415) return 'audio-unsupported';
  if (error.status === 429) return 'rate-limit';
  if (error.status === 0 || error.status >= 500) return 'network';
  return 'unknown';
}

/** "hoy a las 18:30", "manana a las 03:10" o "mas tarde", en la zona horaria dada. */
export function formatReturnTime(
  retryAfterSeconds: number | null,
  { now = Date.now(), timeZone }: DescribeOptions = {},
): string {
  if (retryAfterSeconds === null) return 'mañana';
  const target = new Date(now + retryAfterSeconds * 1000);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone });
  const time = new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(target);
  const dayDiff = Math.round(
    (Date.parse(day.format(target)) - Date.parse(day.format(new Date(now)))) / 86_400_000,
  );
  if (dayDiff === 0) return `hoy a las ${time}`;
  if (dayDiff === 1) return `mañana a las ${time}`;
  return 'más tarde';
}

/** Esperas cortas son rafagas ("vas muy rapido"); las largas, el limite por hora. */
export function rateLimitMessage(seconds: number): string {
  return seconds < 120
    ? `Vas muy rápido. Espera ${formatWait(seconds)}`
    : `Llegaste al límite por hora. Espera ${formatWait(seconds)}`;
}

const DICTATION_FALLBACK =
  'Mientras, usaremos el dictado del navegador (puede enviar el audio a su proveedor). Toca para hablar otra vez.';

/**
 * Aviso cuando /api/transcribe responde 429 y se pasa al dictado del navegador: dice si fue el
 * limite de grabaciones por hora o la cuota del dia, y cuando vuelve (segun `Retry-After`).
 */
export function transcribeFallbackNotice(error: ApiError, options: DescribeOptions = {}): UiError {
  const retry = error.retryAfterSeconds;
  const kind = kindOf(error);
  // Tipo propio: 'rate-limit' o 'quota' activarian el contador o el bloqueo del chat.
  const base = {
    kind: 'transcribe-fallback' as const,
    retryAfterSeconds: retry,
    tone: 'status' as const,
    action: 'dismiss' as const,
  };
  if (kind === 'quota' || kind === 'client-limit') {
    return {
      ...base,
      message: `La transcripción gratuita de hoy se agotó. Vuelve ${formatReturnTime(retry, options)}. ${DICTATION_FALLBACK}`,
    };
  }
  if (kind === 'rate-limit') {
    const when =
      retry === null
        ? 'en un rato'
        : retry < 120
          ? `en ${formatWait(retry)}`
          : formatReturnTime(retry, options);
    return {
      ...base,
      message: `Llegaste al límite de grabaciones por hora. La transcripción vuelve ${when}. ${DICTATION_FALLBACK}`,
    };
  }
  return {
    ...base,
    message: `La transcripción del servidor no está disponible ahora. ${DICTATION_FALLBACK}`,
  };
}

/** Traduce cualquier error a un aviso en espanol. Nunca expone el `message` del servidor. */
export function describeError(
  error: unknown,
  surface: ErrorSurface,
  options: DescribeOptions = {},
): UiError {
  const apiError = error instanceof ApiError ? error : new ApiError(0, 'NETWORK_ERROR');
  const kind = kindOf(apiError);
  const retry = apiError.retryAfterSeconds;
  const base = { kind, retryAfterSeconds: retry, tone: 'alert' as const };
  const comeBack = formatReturnTime(retry, options);

  switch (kind) {
    case 'quota':
      return {
        ...base,
        action: surface === 'chat' ? 'demo' : 'write',
        message:
          surface === 'chat'
            ? `La cuota gratuita de hoy se agotó. Vuelve ${comeBack} (hora aproximada) o prueba el modo demo.`
            : `La transcripción gratuita de hoy se agotó. Vuelve ${comeBack} (hora aproximada) o escribe tu mensaje.`,
      };
    case 'client-limit':
      return {
        ...base,
        action: surface === 'transcribe' ? 'write' : 'demo',
        message: `Llegaste al límite de práctica de hoy. Vuelve ${comeBack} o prueba el modo demo.`,
      };
    case 'rate-limit': {
      const seconds = retry ?? DEFAULT_COOLDOWN_SECONDS;
      return {
        ...base,
        tone: 'status',
        retryAfterSeconds: seconds,
        action: 'dismiss',
        message: rateLimitMessage(seconds),
      };
    }
    case 'audio-too-large':
      return {
        ...base,
        action: 'record',
        message: 'El audio es demasiado pesado. Graba un mensaje más corto.',
      };
    case 'audio-unsupported':
      return {
        ...base,
        action: 'write',
        message: 'Tu navegador grabó un formato que no aceptamos. Escribe el mensaje.',
      };
    case 'audio-too-long':
      return {
        ...base,
        action: 'record',
        message: 'Pasaste de 30 segundos. Intenta con frases más cortas.',
      };
    case 'no-speech':
      return {
        ...base,
        action: 'record',
        message: 'No te escuché. Acércate al micrófono e inténtalo de nuevo.',
      };
    case 'hint-unavailable':
      return { ...base, action: 'retry', message: 'No pudimos generar una pista ahora.' };
    case 'session-expired':
      return {
        ...base,
        action: 'retry',
        message: 'Tu sesión caducó y no pudimos recuperarla. Reintenta para empezar una nueva.',
      };
    case 'session-closed':
      return {
        ...base,
        action: 'retry',
        message: 'Esa sesión ya estaba cerrada. Reintenta para abrir una nueva.',
      };
    case 'session-full':
      return {
        ...base,
        action: 'finish',
        message: `Llegaste al máximo de ${MAX_SESSION_TURNS} turnos de esta sesión. Termina la charla para ver tu resumen.`,
      };
    case 'session-empty':
      return {
        ...base,
        tone: 'status',
        action: 'dismiss',
        message: 'Todavía no hay turnos guardados para resumir.',
      };
    case 'mic-denied':
    case 'mic-unavailable':
    case 'mic-silent':
      return micError(kind);
    case 'network':
      return { ...base, action: 'retry', message: 'No pudimos conectar con la IA.' };
    // 'transcribe-fallback' solo lo produce transcribeFallbackNotice; aqui no se alcanza.
    case 'transcribe-fallback':
    case 'unknown':
      return { ...base, action: 'retry', message: 'Algo salió mal. Inténtalo de nuevo.' };
  }
}

/** Avisos de micrófono: no vienen de la API, los genera el navegador. */
export function micError(kind: 'mic-denied' | 'mic-unavailable' | 'mic-silent'): UiError {
  if (kind === 'mic-silent') {
    return {
      kind,
      retryAfterSeconds: null,
      tone: 'status',
      action: 'record',
      message:
        'No te escuchamos: la grabación quedó en silencio. Revisa que el micrófono no esté silenciado e inténtalo de nuevo.',
    };
  }
  return {
    kind,
    retryAfterSeconds: null,
    tone: 'alert',
    action: 'write',
    message:
      kind === 'mic-denied'
        ? 'Sin acceso al micrófono. Actívalo en el candado de la barra de direcciones o escribe tu mensaje.'
        : 'No pudimos usar el micrófono. Escribe tu mensaje.',
  };
}

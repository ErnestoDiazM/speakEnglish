import { describe, expect, it } from 'vitest';
import {
  ApiError,
  describeError,
  formatReturnTime,
  parseRetryAfter,
  transcribeFallbackNotice,
} from './errors';

const NOW = Date.parse('2026-12-10T15:00:00Z');

describe('parseRetryAfter', () => {
  it('acepta segundos enteros', () => {
    expect(parseRetryAfter('120')).toBe(120);
    expect(parseRetryAfter(' 0 ')).toBe(0);
  });

  it('acepta fecha HTTP y devuelve segundos restantes', () => {
    expect(parseRetryAfter('Thu, 10 Dec 2026 15:01:30 GMT', NOW)).toBe(90);
  });

  it('una fecha pasada da 0', () => {
    expect(parseRetryAfter('Thu, 10 Dec 2026 14:00:00 GMT', NOW)).toBe(0);
  });

  it('valores ausentes o ilegibles dan null', () => {
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('')).toBeNull();
    expect(parseRetryAfter('pronto')).toBeNull();
  });
});

describe('formatReturnTime', () => {
  it('mismo dia local: hoy a las HH:MM', () => {
    expect(formatReturnTime(3 * 3600, { now: NOW, timeZone: 'UTC' })).toBe('hoy a las 18:00');
  });

  it('dia siguiente: manana a las HH:MM', () => {
    expect(formatReturnTime(10 * 3600, { now: NOW, timeZone: 'UTC' })).toBe('mañana a las 01:00');
  });

  it('respeta la zona horaria del usuario', () => {
    // 2026-12-10 18:00Z es 15:00 en Santiago (UTC-3 en verano).
    expect(formatReturnTime(3 * 3600, { now: NOW, timeZone: 'America/Santiago' })).toBe(
      'hoy a las 15:00',
    );
  });

  it('sin Retry-After: manana', () => {
    expect(formatReturnTime(null)).toBe('mañana');
  });

  it('mas de un dia: mas tarde', () => {
    expect(formatReturnTime(3 * 86_400, { now: NOW, timeZone: 'UTC' })).toBe('más tarde');
  });
});

describe('describeError', () => {
  const opts = { now: NOW, timeZone: 'UTC' };

  it('QUOTA_EXHAUSTED en chat usa la hora de Retry-After y ofrece demo', () => {
    const ui = describeError(new ApiError(429, 'QUOTA_EXHAUSTED', 3 * 3600), 'chat', opts);
    expect(ui.action).toBe('demo');
    expect(ui.message).toBe(
      'La cuota gratuita de hoy se agotó. Vuelve hoy a las 18:00 (hora aproximada) o prueba el modo demo.',
    );
  });

  it('sin Retry-After dice mañana', () => {
    expect(describeError(new ApiError(429, 'QUOTA_EXHAUSTED'), 'chat', opts).message).toContain(
      'Vuelve mañana',
    );
  });

  it('CLIENT_DAILY_LIMIT', () => {
    const ui = describeError(new ApiError(429, 'CLIENT_DAILY_LIMIT', 3600), 'transcribe', opts);
    expect(ui.kind).toBe('client-limit');
    expect(ui.action).toBe('write');
    expect(ui.message).toBe(
      'Llegaste al límite de práctica de hoy. Vuelve hoy a las 16:00 o prueba el modo demo.',
    );
  });

  it('CLIENT_DAILY_LIMIT desde chat y pista ofrece el modo demo y no se confunde con la cuota', () => {
    const quota = describeError(new ApiError(429, 'QUOTA_EXHAUSTED', 3600), 'chat', opts);
    for (const surface of ['chat', 'hint'] as const) {
      const ui = describeError(new ApiError(429, 'CLIENT_DAILY_LIMIT', 3600), surface, opts);
      expect(ui).toMatchObject({ kind: 'client-limit', action: 'demo', retryAfterSeconds: 3600 });
      expect(ui.message).not.toBe(quota.message);
      expect(ui.message).toContain('16:00');
    }
  });

  it('TOO_MANY_REQUESTS lleva cuenta atras y es informativo', () => {
    const ui = describeError(new ApiError(429, 'TOO_MANY_REQUESTS', 12), 'chat');
    expect(ui).toMatchObject({ kind: 'rate-limit', tone: 'status', retryAfterSeconds: 12 });
    expect(ui.message).toBe('Vas muy rápido. Espera 12 s');
  });

  it('TOO_MANY_REQUESTS con espera larga dice que es el limite por hora, en minutos', () => {
    const ui = describeError(new ApiError(429, 'TOO_MANY_REQUESTS', 3540), 'chat');
    expect(ui.message).toBe('Llegaste al límite por hora. Espera 59 min');
  });

  it('TOO_MANY_REQUESTS sin Retry-After usa una espera por defecto', () => {
    expect(describeError(new ApiError(429, 'TOO_MANY_REQUESTS'), 'hint').retryAfterSeconds).toBe(
      15,
    );
  });

  it.each([
    [
      new ApiError(413, 'PAYLOAD_TOO_LARGE'),
      'audio-too-large',
      'El audio es demasiado pesado. Graba un mensaje más corto.',
    ],
    [
      new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE'),
      'audio-unsupported',
      'Tu navegador grabó un formato que no aceptamos. Escribe el mensaje.',
    ],
    [
      new ApiError(422, 'UNSUPPORTED_AUDIO'),
      'audio-unsupported',
      'Tu navegador grabó un formato que no aceptamos. Escribe el mensaje.',
    ],
    [
      new ApiError(422, 'AUDIO_TOO_LONG'),
      'audio-too-long',
      'Pasaste de 30 segundos. Intenta con frases más cortas.',
    ],
    [
      new ApiError(422, 'NO_SPEECH_DETECTED'),
      'no-speech',
      'No te escuché. Acércate al micrófono e inténtalo de nuevo.',
    ],
  ])('audio: %o', (error, kind, message) => {
    expect(describeError(error, 'transcribe')).toMatchObject({ kind, message });
  });

  it('HINT_UNAVAILABLE, red y 5xx', () => {
    expect(describeError(new ApiError(503, 'HINT_UNAVAILABLE'), 'hint').kind).toBe(
      'hint-unavailable',
    );
    expect(describeError(new ApiError(0, 'NETWORK_ERROR'), 'chat').message).toBe(
      'No pudimos conectar con la IA.',
    );
    expect(describeError(new ApiError(500, 'INTERNAL_SERVER_ERROR'), 'chat').kind).toBe('network');
    expect(describeError(new TypeError('boom'), 'chat').kind).toBe('network');
  });

  it('SESSION_NOT_FOUND y SESSION_CLOSED invitan a reintentar con una sesion nueva', () => {
    const expired = describeError(new ApiError(404, 'SESSION_NOT_FOUND'), 'chat');
    expect(expired).toMatchObject({ kind: 'session-expired', action: 'retry', tone: 'alert' });
    expect(expired.message).toBe(
      'Tu sesión caducó y no pudimos recuperarla. Reintenta para empezar una nueva.',
    );
    const closed = describeError(new ApiError(409, 'SESSION_CLOSED'), 'chat');
    expect(closed).toMatchObject({ kind: 'session-closed', action: 'retry' });
    expect(closed.message).toBe('Esa sesión ya estaba cerrada. Reintenta para abrir una nueva.');
  });

  it('SESSION_FULL lleva a Terminar charla y menciona el maximo de turnos', () => {
    const ui = describeError(new ApiError(409, 'SESSION_FULL'), 'chat');
    expect(ui).toMatchObject({ kind: 'session-full', action: 'finish' });
    expect(ui.message).toBe(
      'Llegaste al máximo de 20 turnos de esta sesión. Termina la charla para ver tu resumen.',
    );
  });

  it('SESSION_EMPTY es informativo', () => {
    const ui = describeError(new ApiError(409, 'SESSION_EMPTY'), 'session');
    expect(ui).toMatchObject({ kind: 'session-empty', tone: 'status', action: 'dismiss' });
    expect(ui.message).toBe('Todavía no hay turnos guardados para resumir.');
  });

  it('CLIENT_DAILY_LIMIT al crear la sesion se muestra como limite de practica del dia', () => {
    const ui = describeError(new ApiError(429, 'CLIENT_DAILY_LIMIT', 3600), 'chat', opts);
    expect(ui).toMatchObject({ kind: 'client-limit', action: 'demo' });
    expect(ui.message).toBe(
      'Llegaste al límite de práctica de hoy. Vuelve hoy a las 16:00 o prueba el modo demo.',
    );
  });

  it('nunca muestra el mensaje del servidor', () => {
    const ui = describeError(new ApiError(400, 'BAD_REQUEST'), 'chat');
    expect(ui.kind).toBe('unknown');
    expect(ui.message).not.toMatch(/BAD_REQUEST/);
  });

  it('ApiError.fromResponse lee code y Retry-After', async () => {
    const response = new Response(JSON.stringify({ code: 'QUOTA_EXHAUSTED', message: 'x' }), {
      status: 429,
      headers: { 'Retry-After': '60' },
    });
    const error = await ApiError.fromResponse(response);
    expect(error).toMatchObject({ status: 429, code: 'QUOTA_EXHAUSTED', retryAfterSeconds: 60 });
    const empty = await ApiError.fromResponse(new Response('no json', { status: 502 }));
    expect(empty.code).toBe('HTTP_502');
  });
});

describe('transcribeFallbackNotice', () => {
  const opts = { now: Date.UTC(2026, 11, 11, 15, 0), timeZone: 'UTC' };

  it('limite por hora: lo nombra y dice a que hora vuelve', () => {
    const ui = transcribeFallbackNotice(new ApiError(429, 'TOO_MANY_REQUESTS', 1800), opts);
    expect(ui).toMatchObject({ kind: 'transcribe-fallback', tone: 'status', action: 'dismiss' });
    expect(ui.message).toContain('límite de grabaciones por hora');
    expect(ui.message).toContain('hoy a las 15:30');
    expect(ui.message).toContain('dictado del navegador');
  });

  it('limite por hora sin Retry-After no inventa una hora', () => {
    const ui = transcribeFallbackNotice(new ApiError(429, 'TOO_MANY_REQUESTS'), opts);
    expect(ui.message).toContain('vuelve en un rato');
  });

  it('cuota del dia agotada: lo dice y cuando vuelve', () => {
    const ui = transcribeFallbackNotice(new ApiError(429, 'QUOTA_EXHAUSTED', 3600), opts);
    expect(ui.kind).toBe('transcribe-fallback');
    expect(ui.message).toContain('se agotó');
    expect(ui.message).toContain('16:00');
  });
});

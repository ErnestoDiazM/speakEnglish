import type { Corrections, Level, Scenario } from '@speak/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TutorStreamer, WebTutorEvent } from '@/lib/api/chat';
import { ApiError, describeError, isAbortError, type UiError } from '@/lib/api/errors';
import type { LocalAudio } from '@/lib/audio-store';
import type { Exchange, InputSource } from '@/lib/exchange';
import { buildHistory } from '@/lib/history';

interface ChatObserver {
  onStart?: () => void;
  onDelta?: (text: string) => void;
  onCorrections?: (corrections: Corrections | null) => void;
  /** Respuesta completa del tutor. */
  onComplete?: (tutorText: string) => void;
  onFail?: (error: UiError, exchange: Exchange) => void;
}

interface Options extends ChatObserver {
  scenario: Scenario;
  level: Level;
  streamer: TutorStreamer;
}

interface SendInput {
  text: string;
  source: InputSource;
  audio: LocalAudio | null;
}

let nextId = 0;

function errorFromEvent(event: Extract<WebTutorEvent, { type: 'error' }>): UiError {
  const status =
    event.code === 'QUOTA_EXHAUSTED' || event.code === 'CLIENT_DAILY_LIMIT' ? 429 : 500;
  return describeError(new ApiError(status, event.code), 'chat');
}

/**
 * Estado de la conversacion en memoria: turnos, streaming y abortos. La fuente de verdad es una
 * ref (para que `send` y `retry` lean siempre el estado mas reciente) reflejada en un estado de
 * React. Un solo turno en vuelo a la vez; se aborta al desmontar o reiniciar.
 */
export function useTutorChat(options: Options) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const list = useRef<Exchange[]>([]);
  const busy = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const commit = useCallback((next: Exchange[]) => {
    list.current = next;
    setExchanges(next);
  }, []);

  const patch = useCallback(
    (id: string, change: Partial<Exchange> | ((current: Exchange) => Partial<Exchange>)) => {
      commit(
        list.current.map((e) =>
          e.id === id ? { ...e, ...(typeof change === 'function' ? change(e) : change) } : e,
        ),
      );
    },
    [commit],
  );

  const run = useCallback(
    async (id: string, signal: AbortSignal) => {
      const { scenario, level, streamer } = latest.current;
      const exchange = list.current.find((e) => e.id === id);
      if (!exchange) return;
      const history = buildHistory(list.current.filter((e) => e.id !== id));
      const fail = (error: UiError) => {
        const failed = list.current.find((e) => e.id === id);
        if (!failed) return;
        patch(id, { status: failed.tutorText ? 'cut' : 'failed', error });
        latest.current.onFail?.(error, failed);
      };

      latest.current.onStart?.();
      try {
        for await (const event of streamer(
          { scenario, level, history, userText: exchange.userText },
          signal,
        )) {
          if (event.type === 'delta') {
            patch(id, (e) => ({ tutorText: e.tutorText + event.text, status: 'streaming' }));
            latest.current.onDelta?.(event.text);
          } else if (event.type === 'corrections') {
            patch(id, { corrections: event.corrections });
            latest.current.onCorrections?.(event.corrections);
          } else if (event.type === 'error') {
            return fail(errorFromEvent(event));
          } else {
            const done = list.current.find((e) => e.id === id);
            patch(id, (e) => ({ status: 'complete', corrections: e.corrections ?? null }));
            latest.current.onComplete?.(done?.tutorText ?? '');
          }
        }
      } catch (error) {
        if (isAbortError(error) || signal.aborted) return;
        fail(describeError(error, 'chat'));
      } finally {
        if (controller.current?.signal === signal) {
          busy.current = false;
          controller.current = null;
        }
      }
    },
    [patch],
  );

  const send = useCallback(
    (input: SendInput): boolean => {
      const text = input.text.trim();
      if (!text || busy.current) return false;
      busy.current = true;
      const id = `x${(nextId += 1)}`;
      const exchange: Exchange = {
        id,
        userText: text,
        source: input.source,
        audio: input.audio,
        tutorText: '',
        corrections: undefined,
        status: 'waiting',
        error: null,
        startedAt: Date.now(),
      };
      commit([...list.current, exchange]);
      const next = new AbortController();
      controller.current = next;
      void run(id, next.signal);
      return true;
    },
    [commit, run],
  );

  /** Reenvia un turno fallido o cortado con el mismo texto y audio; el parcial se descarta. */
  const retry = useCallback(
    (id: string): boolean => {
      const failed = list.current.find((e) => e.id === id);
      if (!failed || busy.current || (failed.status !== 'failed' && failed.status !== 'cut'))
        return false;
      commit(list.current.filter((e) => e.id !== id));
      return send({ text: failed.userText, source: failed.source, audio: failed.audio });
    },
    [commit, send],
  );

  const abort = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    busy.current = false;
  }, []);

  /** Vacia la conversacion (y aborta lo que vuele). Devuelve los turnos quitados. */
  const reset = useCallback((): Exchange[] => {
    abort();
    const removed = list.current;
    commit([]);
    return removed;
  }, [abort, commit]);

  const dropAudio = useCallback(
    (urls: readonly string[]) => {
      if (!list.current.some((e) => e.audio && urls.includes(e.audio.url))) return;
      commit(
        list.current.map((e) =>
          e.audio && urls.includes(e.audio.url) ? { ...e, audio: null } : e,
        ),
      );
    },
    [commit],
  );

  useEffect(() => abort, [abort]);

  return { exchanges, send, retry, reset, abort, dropAudio };
}

import { describe, expect, it, vi } from 'vitest';
import type { ChatRequest, SessionCredentials, WebTutorEvent } from './api/chat';
import { ApiError } from './api/errors';
import { deleteSession } from './api/sessions';
import { createSessionStreamer } from './session-streamer';

const request: ChatRequest = { scenario: 'small-talk', level: 'B1', history: [], userText: 'Hi' };
const signal = new AbortController().signal;

const first: SessionCredentials = { sessionId: 'id-1', token: 'tok-1' };
const second: SessionCredentials = { sessionId: 'id-2', token: 'tok-2' };

const ok: WebTutorEvent[] = [
  { type: 'delta', text: 'Hello' },
  { type: 'corrections', corrections: null },
  { type: 'done' },
];

async function collect(source: AsyncIterable<WebTutorEvent>) {
  const out: WebTutorEvent[] = [];
  for await (const event of source) out.push(event);
  return out;
}

async function* events(list: WebTutorEvent[]) {
  for (const event of list) yield event;
}

// eslint-disable-next-line require-yield
async function* fails(error: unknown): AsyncGenerator<WebTutorEvent> {
  throw error;
}

const notFound = () => new ApiError(404, 'SESSION_NOT_FOUND');

function setup(streams: ((session: SessionCredentials) => AsyncIterable<WebTutorEvent>)[]) {
  const created = [first, second];
  const create = vi.fn(async () => created.shift() ?? second);
  const used: SessionCredentials[] = [];
  const queue = [...streams];
  const stream = vi.fn((_request: ChatRequest, current: SessionCredentials | null) => {
    const session = current as SessionCredentials;
    used.push(session);
    return (queue.shift() ?? (() => events(ok)))(session);
  });
  return {
    streamer: createSessionStreamer(
      { create, stream, remove: async () => undefined },
      { persist: true },
    ),
    create,
    stream,
    used,
  };
}

describe('createSessionStreamer', () => {
  it('crea la sesion perezosamente en el primer envio y la reutiliza', async () => {
    const { streamer, create, used } = setup([]);
    expect(streamer.credentials()).toBeNull();
    expect(create).not.toHaveBeenCalled();

    await collect(streamer.stream(request, signal));
    await collect(streamer.stream(request, signal));

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ scenario: 'small-talk', level: 'B1' }, signal);
    expect(used).toEqual([first, first]);
    expect(streamer.credentials()).toEqual(first);
  });

  it('discard hace que el siguiente envio cree otra sesion', async () => {
    const { streamer, create, used } = setup([]);
    await collect(streamer.stream(request, signal));
    streamer.discard();
    expect(streamer.credentials()).toBeNull();
    await collect(streamer.stream(request, signal));
    expect(create).toHaveBeenCalledTimes(2);
    expect(used).toEqual([first, second]);
  });

  it('SESSION_NOT_FOUND en una sesion existente: crea otra y reintenta una vez con la misma peticion', async () => {
    const { streamer, create, stream, used } = setup([() => events(ok), () => fails(notFound())]);
    await collect(streamer.stream(request, signal));

    const out = await collect(
      streamer.stream({ ...request, userText: 'Texto del alumno' }, signal),
    );

    expect(out).toEqual(ok);
    expect(create).toHaveBeenCalledTimes(2);
    expect(used).toEqual([first, first, second]);
    expect(stream.mock.calls.at(-1)?.[0]).toMatchObject({ userText: 'Texto del alumno' });
    expect(streamer.credentials()).toEqual(second);
  });

  it('si el reintento tambien da 404 lanza el error y descarta la sesion (solo un reintento)', async () => {
    const { streamer, create } = setup([
      () => events(ok),
      () => fails(notFound()),
      () => fails(notFound()),
    ]);
    await collect(streamer.stream(request, signal));

    await expect(collect(streamer.stream(request, signal))).rejects.toMatchObject({
      code: 'SESSION_NOT_FOUND',
    });
    expect(create).toHaveBeenCalledTimes(2);
    expect(streamer.credentials()).toBeNull();
  });

  it('una sesion recien creada que da 404 no se reintenta', async () => {
    const { streamer, create } = setup([() => fails(notFound())]);
    await expect(collect(streamer.stream(request, signal))).rejects.toMatchObject({
      code: 'SESSION_NOT_FOUND',
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect(streamer.credentials()).toBeNull();
  });

  it('no reintenta si ya se emitio algun evento', async () => {
    async function* partial(): AsyncGenerator<WebTutorEvent> {
      yield { type: 'delta', text: 'Hel' };
      throw notFound();
    }
    const { streamer, create } = setup([() => events(ok), () => partial()]);
    await collect(streamer.stream(request, signal));
    await expect(collect(streamer.stream(request, signal))).rejects.toMatchObject({
      code: 'SESSION_NOT_FOUND',
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each(['SESSION_FULL', 'QUOTA_EXHAUSTED', 'TOO_MANY_REQUESTS'])(
    '%s se propaga sin reintento y conserva la sesion',
    async (code) => {
      const { streamer, create } = setup([() => events(ok), () => fails(new ApiError(409, code))]);
      await collect(streamer.stream(request, signal));
      await expect(collect(streamer.stream(request, signal))).rejects.toMatchObject({ code });
      expect(create).toHaveBeenCalledTimes(1);
      expect(streamer.credentials()).toEqual(first);
    },
  );

  it('SESSION_CLOSED descarta la sesion sin reintentar (el "Reintentar" de la UI abre otra)', async () => {
    const { streamer, create } = setup([
      () => events(ok),
      () => fails(new ApiError(409, 'SESSION_CLOSED')),
    ]);
    await collect(streamer.stream(request, signal));
    await expect(collect(streamer.stream(request, signal))).rejects.toMatchObject({
      code: 'SESSION_CLOSED',
    });
    expect(streamer.credentials()).toBeNull();
    await collect(streamer.stream(request, signal));
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('un fallo al crear la sesion (limite diario) se propaga y no deja sesion', async () => {
    const create = vi.fn().mockRejectedValue(new ApiError(429, 'CLIENT_DAILY_LIMIT', 3600));
    const stream = vi.fn(() => events(ok));
    const streamer = createSessionStreamer(
      { create, stream, remove: async () => undefined },
      { persist: true },
    );
    await expect(collect(streamer.stream(request, signal))).rejects.toMatchObject({
      code: 'CLIENT_DAILY_LIMIT',
    });
    expect(stream).not.toHaveBeenCalled();
    expect(streamer.credentials()).toBeNull();
  });
});

describe('persist = false (el alumno no activo guardar sus frases)', () => {
  function anonymous() {
    const create = vi.fn(async () => first);
    const remove = vi.fn(async () => undefined);
    const stream = vi.fn<
      (
        r: ChatRequest,
        s: SessionCredentials | null,
        sig: AbortSignal,
      ) => AsyncIterable<WebTutorEvent>
    >(() => events(ok));
    return {
      streamer: createSessionStreamer({ create, stream, remove }, { persist: false }),
      create,
      remove,
      stream,
    };
  }

  it('nunca crea sesion y pasa null al stream, en cada envio', async () => {
    const { streamer, create, stream } = anonymous();

    expect(await collect(streamer.stream(request, signal))).toEqual(ok);
    await collect(streamer.stream(request, signal));

    expect(create).not.toHaveBeenCalled();
    expect(stream).toHaveBeenCalledTimes(2);
    expect(stream).toHaveBeenNthCalledWith(1, request, null, signal);
    expect(streamer.credentials()).toBeNull();
  });

  it('un 404 de sesion no se reintenta ni crea nada: el error se propaga', async () => {
    const create = vi.fn(async () => first);
    const stream = vi.fn(() => fails(notFound()));
    const streamer = createSessionStreamer(
      { create, stream, remove: async () => undefined },
      { persist: false },
    );
    await expect(collect(streamer.stream(request, signal))).rejects.toMatchObject({
      code: 'SESSION_NOT_FOUND',
    });
    expect(create).not.toHaveBeenCalled();
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it('discard con deleteRemote no llama a la API (no hay sesion que borrar)', async () => {
    const { streamer, remove } = anonymous();
    await collect(streamer.stream(request, signal));
    streamer.discard({ deleteRemote: true });
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('discard con deleteRemote', () => {
  function withFetch(fetchImpl: typeof fetch) {
    const create = vi.fn(async () => first);
    const stream = vi.fn(() => events(ok));
    const streamer = createSessionStreamer(
      {
        create,
        stream,
        remove: (session) =>
          deleteSession(session, undefined, { fetch: fetchImpl, baseUrl: 'http://api.test' }),
      },
      { persist: true },
    );
    return streamer;
  }

  it('borra en el servidor con la cabecera del token y olvida la sesion', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const streamer = withFetch(fetchMock as unknown as typeof fetch);
    await collect(streamer.stream(request, signal));

    streamer.discard({ deleteRemote: true });

    expect(streamer.credentials()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api.test/api/sessions/id-1');
    expect(init.method).toBe('DELETE');
    expect(Object.values(init.headers as Record<string, string>)).toEqual(['tok-1']);
  });

  it('no llama a la API si no hay sesion o si no se pide borrar', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const streamer = withFetch(fetchMock as unknown as typeof fetch);
    streamer.discard({ deleteRemote: true });
    await collect(streamer.stream(request, signal));
    streamer.discard();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(streamer.credentials()).toBeNull();
  });

  it('no lanza si el DELETE falla (red o 500)', async () => {
    for (const impl of [
      vi.fn(async () => {
        throw new TypeError('network');
      }),
      vi.fn(async () => new Response(null, { status: 500 })),
    ]) {
      const streamer = withFetch(impl as unknown as typeof fetch);
      await collect(streamer.stream(request, signal));
      expect(() => streamer.discard({ deleteRemote: true })).not.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(impl).toHaveBeenCalledTimes(1);
    }
  });

  it('no lanza si remove falla de forma sincrona', async () => {
    const streamer = createSessionStreamer(
      {
        create: async () => first,
        stream: () => events(ok),
        remove: () => {
          throw new Error('boom');
        },
      },
      { persist: true },
    );
    await collect(streamer.stream(request, signal));
    expect(() => streamer.discard({ deleteRemote: true })).not.toThrow();
  });
});

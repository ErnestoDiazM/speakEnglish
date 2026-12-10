'use client';

import type { SessionSummary } from '@speak/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SessionCredentials } from '@/lib/api/chat';
import { deleteSession, requestSummaryWithRetry } from '@/lib/api/sessions';
import { mergeSummary } from '@/lib/summary';

/** El resumen con IA puede tardar unos segundos; pasado esto se queda el local. */
const SUMMARY_TIMEOUT_MS = 30_000;

const DELETE_FAILED = 'No pudimos borrar tu sesión ahora. Inténtalo de nuevo.';

export type DeletionState =
  | { status: 'idle' }
  | { status: 'deleting' }
  | { status: 'deleted' }
  | { status: 'failed'; message: string };

interface Options {
  /** Resumen local, ya calculado: se muestra de inmediato. */
  local: SessionSummary;
  /** Sesion guardada en la API, o null (modo demo o sin ningun turno enviado a la API). */
  session: SessionCredentials | null;
  /** Se llama tras borrar la sesion para que la pantalla olvide sus credenciales. */
  onDeleted: () => void;
}

/**
 * Enriquece el resumen local con POST /api/sessions/:id/summary y gestiona el borrado. Cualquier
 * fallo de la API deja el resumen local sin mostrar error: el local ya es util por si solo.
 */
export function useSessionSummary({ local, session, onDeleted }: Options) {
  const [remote, setRemote] = useState<SessionSummary | null>(null);
  const [loading, setLoading] = useState(session !== null);
  const [deletion, setDeletion] = useState<DeletionState>({ status: 'idle' });
  // Una sola peticion por montaje: React StrictMode repite los efectos en desarrollo y el
  // servidor cierra la sesion y gasta cuota en cada llamada.
  const pending = useRef<Promise<SessionSummary | null> | null>(null);
  const deleting = useRef(false);

  useEffect(() => {
    if (!session) return;
    let active = true;
    pending.current ??= requestSummaryWithRetry(
      session,
      AbortSignal.timeout(SUMMARY_TIMEOUT_MS),
    ).catch(() => null);
    void pending.current.then((summary) => {
      if (!active) return;
      setRemote(summary);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [session]);

  const remove = useCallback(async () => {
    if (!session || deleting.current) return;
    deleting.current = true;
    setDeletion({ status: 'deleting' });
    try {
      await deleteSession(session, AbortSignal.timeout(SUMMARY_TIMEOUT_MS));
      setDeletion({ status: 'deleted' });
      onDeleted();
    } catch {
      setDeletion({ status: 'failed', message: DELETE_FAILED });
    } finally {
      deleting.current = false;
    }
  }, [session, onDeleted]);

  return {
    summary: mergeSummary(local, remote),
    loading,
    deletion,
    /** Hay algo guardado que borrar: sesion real y aun no borrada. */
    canDelete: session !== null && deletion.status !== 'deleted',
    remove,
  };
}

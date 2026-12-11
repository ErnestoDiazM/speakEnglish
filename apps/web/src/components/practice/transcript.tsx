'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { prefersReducedMotion } from '@/lib/dom';
import { ArrowDownIcon } from '../icons';
import { btnOutline, column, shell } from '../ui';

const BOTTOM_THRESHOLD_PX = 64;
/** Aire sobre la frase del alumno cuando queda arriba de la vista (igual al py-6 del contenido). */
const ANCHOR_GAP_PX = 24;

interface TranscriptProps {
  children: ReactNode;
  label: string;
  /** Id del ultimo intercambio. Al cambiar, ese intercambio sube al inicio de la vista. */
  anchorId?: string;
}

/**
 * Zona de scroll de la conversacion. Al enviar una frase, la vista sube con suavidad hasta dejar
 * esa frase arriba, y la respuesta del tutor crece debajo sin mover la vista. Un espaciador al
 * final da el alto que falta para que la frase llegue arriba aunque la respuesta aun sea corta.
 * Sin intercambio nuevo, sigue el final solo si el alumno ya estaba abajo; si subio a releer,
 * muestra "Ir al ultimo mensaje". `role="log"` con aria-live="off": el texto completo se anuncia
 * una sola vez en otra region al terminar cada respuesta.
 */
export function Transcript({ children, label, anchorId }: TranscriptProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const stuck = useRef(true);
  const [atBottom, setAtBottom] = useState(true);

  const scrollToEnd = useCallback((smooth: boolean) => {
    const element = scroller.current;
    if (!element) return;
    element.scrollTo({
      top: element.scrollHeight,
      behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
    });
  }, []);

  /** Posicion de scroll que deja el ancla arriba, o null si no hay ancla. */
  const anchorTop = useCallback((): number | null => {
    const element = scroller.current;
    const target = anchor.current;
    if (!element || !target?.isConnected) return null;
    const offset = target.getBoundingClientRect().top - element.getBoundingClientRect().top;
    return Math.max(0, element.scrollTop + offset - ANCHOR_GAP_PX);
  }, []);

  /** Ajusta el espaciador para que el ancla pueda quedar arriba; se encoge a medida que la respuesta crece. */
  const fitSpacer = useCallback(() => {
    const element = scroller.current;
    const body = content.current;
    const gap = spacer.current;
    if (!element || !body || !gap) return;
    const top = anchorTop();
    const needed = top === null ? 0 : top + element.clientHeight - body.offsetHeight;
    gap.style.height = `${Math.max(0, Math.round(needed))}px`;
  }, [anchorTop]);

  useEffect(() => {
    const body = content.current;
    const element = scroller.current;
    if (!body || !element) return;
    const observer = new ResizeObserver(() => {
      if (anchor.current) fitSpacer();
      else if (stuck.current) scrollToEnd(false);
    });
    observer.observe(body);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fitSpacer, scrollToEnd]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (!anchorId) {
      // Conversacion reiniciada: sin ancla, vuelve a seguir el final.
      anchor.current = null;
      if (spacer.current) spacer.current.style.height = '0px';
      return;
    }
    anchor.current = element.querySelector<HTMLElement>(
      `[data-exchange="${CSS.escape(anchorId)}"]`,
    );
    fitSpacer();
    const top = anchorTop();
    if (top === null) return;
    element.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [anchorId, anchorTop, fitSpacer]);

  function onScroll() {
    const element = scroller.current;
    if (!element) return;
    const near =
      element.scrollHeight - element.scrollTop - element.clientHeight < BOTTOM_THRESHOLD_PX;
    stuck.current = near;
    setAtBottom(near);
  }

  function jumpToEnd() {
    anchor.current = null;
    if (spacer.current) spacer.current.style.height = '0px';
    stuck.current = true;
    scrollToEnd(true);
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        onScroll={onScroll}
        role="log"
        aria-live="off"
        aria-label={label}
        tabIndex={0}
        className="h-full overflow-y-auto overscroll-contain"
      >
        <div ref={content} className={`${shell} py-6`}>
          <div className={`${column} flex flex-col gap-8`}>{children}</div>
        </div>
        <div ref={spacer} aria-hidden="true" />
      </div>
      {atBottom ? null : (
        <button
          type="button"
          onClick={jumpToEnd}
          aria-label="Ir al último mensaje"
          className={`${btnOutline} absolute right-4 bottom-3 shadow-sm max-sm:size-11 max-sm:p-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2`}
        >
          <ArrowDownIcon className="size-5" />
          <span className="max-sm:hidden">Ir al último mensaje</span>
        </button>
      )}
    </div>
  );
}

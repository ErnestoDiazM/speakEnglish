'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { prefersReducedMotion } from '@/lib/dom';
import { ArrowDownIcon } from '../icons';
import { btnOutline, column, shell } from '../ui';

const BOTTOM_THRESHOLD_PX = 64;

/**
 * Zona de scroll de la conversacion. Sigue el final solo si el alumno ya estaba abajo; si subio
 * a releer, muestra "Ir al ultimo mensaje". `role="log"` con aria-live="off": el texto completo
 * se anuncia una sola vez en otra region al terminar cada respuesta.
 */
export function Transcript({ children, label }: { children: ReactNode; label: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const element = content.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (stuck.current) scrollToEnd(false);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [scrollToEnd]);

  function onScroll() {
    const element = scroller.current;
    if (!element) return;
    const near =
      element.scrollHeight - element.scrollTop - element.clientHeight < BOTTOM_THRESHOLD_PX;
    stuck.current = near;
    setAtBottom(near);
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
      </div>
      {atBottom ? null : (
        <button
          type="button"
          onClick={() => {
            stuck.current = true;
            scrollToEnd(true);
          }}
          className={`${btnOutline} absolute bottom-3 left-1/2 -translate-x-1/2`}
        >
          <ArrowDownIcon className="size-5" />
          Ir al último mensaje
        </button>
      )}
    </div>
  );
}

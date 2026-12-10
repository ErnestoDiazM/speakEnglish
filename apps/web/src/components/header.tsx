import Link from 'next/link';
import type { ReactNode } from 'react';

/** Cabecera sticky comun a `/` y `/practica`. `children` va a la derecha de la marca. */
export function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-outline-variant bg-background">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 md:px-8">
        <Link
          href="/"
          aria-label="arIA, ir al inicio"
          className="font-display text-headline-md leading-none text-primary"
        >
          arIA
        </Link>
        {children}
      </div>
    </header>
  );
}

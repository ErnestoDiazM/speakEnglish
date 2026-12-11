/** Clases compartidas de botones y chips (Tailwind las detecta en este archivo). */
const pill =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold transition-state select-none';

export const btnPrimary = `${pill} on-primary-focus border border-primary bg-primary text-on-primary hover:bg-primary-container aria-disabled:border-outline aria-disabled:bg-surface-container aria-disabled:text-on-surface-variant aria-disabled:hover:bg-surface-container`;

export const btnOutline = `${pill} border border-outline bg-surface-container-lowest text-on-surface hover:bg-surface-container-low aria-disabled:text-on-surface-variant`;

/** Pill pequena (Repetir, OIR, velocidad...). Mantiene 44 px de alto tactil. */
export const btnPill = `${pill} border border-outline bg-surface-container-lowest px-4 text-[0.9375rem] font-medium text-on-surface hover:bg-surface-container-low aria-pressed:bg-surface-container aria-disabled:text-on-surface-variant`;

export const chip = `${pill} shrink-0 whitespace-nowrap border border-outline bg-surface-container px-4 text-[0.9375rem] font-medium text-on-surface hover:bg-surface-container-low aria-disabled:cursor-not-allowed aria-disabled:border-outline-variant aria-disabled:bg-transparent aria-disabled:text-on-surface-variant aria-disabled:hover:bg-transparent`;

/** Contenedor de pagina y columna de lectura (max. 720 px, alineada a la izquierda en desktop). */
export const shell = 'mx-auto w-full max-w-6xl px-4 md:px-8';
export const column = 'mx-auto w-full max-w-[720px]';

/** Enlace secundario con icono (p. ej. "Ver código en GitHub"): borde suave y texto verde. */
export const btnLink = `${pill} border border-outline-variant bg-surface-container-lowest text-[0.9375rem] text-secondary hover:bg-surface-container-low`;

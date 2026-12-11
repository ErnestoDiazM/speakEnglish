'use client';

import {
  createContext,
  useCallback,
  useContext,
  useId,
  useRef,
  type MouseEvent,
  type RefObject,
  type ReactNode,
} from 'react';
import {
  ARCH_BADGE,
  ARCH_CLOSE_CTA,
  ARCH_CLOSE_LABEL,
  ARCH_DECISIONS,
  ARCH_DECISIONS_TITLE,
  ARCH_FLOW,
  ARCH_FLOW_TITLE,
  ARCH_INTRO,
  ARCH_MODELS,
  ARCH_MODELS_TITLE,
  ARCH_REPO_LABEL,
  ARCH_STACK,
  ARCH_STACK_LABEL,
  ARCH_TITLE,
  RECRUITER_CARD_TEXT,
  RECRUITER_CARD_TITLE,
  RECRUITER_TRIGGER_LABEL,
  RECRUITER_TRIGGER_SHORT,
} from '@/lib/architecture-copy';
import { REPO_URL } from '@/lib/config';
import { ArrowDownIcon, CloseIcon, LayersIcon } from './icons';
import { btnOutline, btnPrimary } from './ui';

type OpenArchitecture = (trigger: HTMLElement) => void;

const ArchitectureContext = createContext<OpenArchitecture | null>(null);

function useOpenArchitecture(): OpenArchitecture {
  const open = useContext(ArchitectureContext);
  if (!open) throw new Error('ArchitectureTrigger must be inside ArchitectureProvider');
  return open;
}

/**
 * Un solo dialogo para la pagina y varios botones que lo abren. Es un `<dialog>` nativo con
 * `showModal()`: el resto de la pagina queda inerte, Esc lo cierra y el foco vuelve al boton que
 * lo abrio.
 */
export function ArchitectureProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const open = useCallback<OpenArchitecture>((trigger) => {
    opener.current = trigger;
    dialog.current?.showModal();
  }, []);

  return (
    <ArchitectureContext.Provider value={open}>
      {children}
      <ArchitectureDialog
        dialogRef={dialog}
        onClosed={() => {
          opener.current?.focus();
          opener.current = null;
        }}
      />
    </ArchitectureContext.Provider>
  );
}

/** Boton de la cabecera: texto completo en desktop, corto en movil. */
export function ArchitectureHeaderButton() {
  const open = useOpenArchitecture();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(event) => open(event.currentTarget)}
      className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-primary px-4 text-[0.9375rem] font-semibold text-primary transition-state hover:bg-surface-container-low"
    >
      <LayersIcon className="size-5 shrink-0" />
      <span className="md:hidden">{RECRUITER_TRIGGER_SHORT}</span>
      <span className="hidden md:inline">{RECRUITER_TRIGGER_LABEL}</span>
    </button>
  );
}

/** Tarjeta del inicio que tambien abre la vista tecnica. */
export function ArchitectureCard() {
  const open = useOpenArchitecture();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(event) => open(event.currentTarget)}
      className="flex w-full items-start gap-3 rounded-card border border-primary bg-surface-container-low p-4 text-left transition-state hover:bg-surface-container-lowest"
    >
      <LayersIcon className="mt-0.5 size-6 shrink-0 text-primary" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-title font-semibold text-primary">{RECRUITER_CARD_TITLE}</span>
        <span className="text-[0.9375rem] text-on-surface-variant">{RECRUITER_CARD_TEXT}</span>
      </span>
      <ArrowDownIcon className="mt-0.5 size-5 shrink-0 -rotate-90 text-primary" />
    </button>
  );
}

interface ArchitectureDialogProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  onClosed: () => void;
}

function ArchitectureDialog({ dialogRef, onClosed }: ArchitectureDialogProps) {
  const titleId = useId();
  const introId = useId();
  const close = () => dialogRef.current?.close();

  // El dialogo no lleva padding propio: un clic cuyo destino es el propio <dialog> cayo en el fondo.
  const closeOnBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={introId}
      onClose={onClosed}
      onClick={closeOnBackdrop}
      className="architecture-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto rounded-card border border-outline-variant bg-surface-container-lowest p-0 text-on-surface"
    >
      <div className="flex flex-col gap-6 p-5 md:p-8">
        <header className="flex items-start justify-between gap-4 border-b border-outline-variant pb-5">
          <div className="flex flex-col gap-2">
            <span className="type-label w-fit rounded-full border border-outline-variant px-3 py-1 text-primary normal-case tracking-normal">
              {ARCH_BADGE}
            </span>
            <h2 id={titleId} className="font-display text-headline-lg text-on-surface">
              {ARCH_TITLE}
            </h2>
            <p id={introId} className="max-w-[60ch] text-body text-on-surface-variant">
              {ARCH_INTRO}
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={ARCH_CLOSE_LABEL}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-outline-variant text-on-surface-variant transition-state hover:bg-surface-container-low hover:text-on-surface"
          >
            <CloseIcon className="size-5" />
          </button>
        </header>

        <section aria-labelledby={`${titleId}-flow`} className="flex flex-col gap-3">
          <h3 id={`${titleId}-flow`} className="type-label text-on-surface-variant">
            {ARCH_FLOW_TITLE}
          </h3>
          <ol className="flex flex-col gap-2 rounded-card bg-surface-container-low p-3 md:flex-row md:items-stretch">
            {ARCH_FLOW.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col items-center gap-2 md:flex-1 md:flex-row"
              >
                <div
                  className={`flex w-full flex-1 flex-col gap-1 self-stretch rounded-banner p-3 ${
                    index === 2
                      ? 'bg-primary text-on-primary'
                      : 'border border-outline-variant bg-surface-container-lowest'
                  }`}
                >
                  <span className="numeric text-[0.8125rem] opacity-80">{index + 1}</span>
                  <span className="font-semibold">{step.title}</span>
                  <span
                    className={`text-[0.875rem] ${index === 2 ? 'text-on-primary' : 'text-on-surface-variant'}`}
                  >
                    {step.detail}
                  </span>
                </div>
                {index < ARCH_FLOW.length - 1 ? (
                  <ArrowDownIcon
                    aria-hidden="true"
                    className="size-5 shrink-0 text-on-surface-variant md:-rotate-90"
                  />
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby={`${titleId}-models`} className="flex flex-col gap-3">
          <h3 id={`${titleId}-models`} className="type-label text-on-surface-variant">
            {ARCH_MODELS_TITLE}
          </h3>
          <dl className="grid gap-3 md:grid-cols-3">
            {ARCH_MODELS.map((model) => (
              <div
                key={model.label}
                className="flex flex-col gap-1 rounded-banner border border-outline-variant p-4"
              >
                <dt className="type-label text-primary">{model.label}</dt>
                <dd className="font-semibold">{model.value}</dd>
                <dd className="text-[0.875rem] text-on-surface-variant">{model.note}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby={`${titleId}-decisions`} className="flex flex-col gap-3">
          <h3 id={`${titleId}-decisions`} className="type-label text-on-surface-variant">
            {ARCH_DECISIONS_TITLE}
          </h3>
          <ul className="grid gap-3 md:grid-cols-2">
            {ARCH_DECISIONS.map((decision) => (
              <li
                key={decision.title}
                className="flex flex-col gap-1 border-l-2 border-primary pl-3"
              >
                <span className="font-semibold">{decision.title}</span>
                <span className="text-[0.875rem] text-on-surface-variant">{decision.detail}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-wrap items-center gap-2 text-[0.875rem]">
          <span id={`${titleId}-stack`} className="type-label text-on-surface-variant">
            {ARCH_STACK_LABEL}
          </span>
          <ul aria-labelledby={`${titleId}-stack`} className="flex flex-wrap gap-2">
            {ARCH_STACK.map((item) => (
              <li
                key={item}
                className="rounded-full bg-surface-container px-3 py-1 text-on-surface"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>

        <footer className="flex flex-col-reverse gap-3 border-t border-outline-variant pt-5 md:flex-row md:items-center md:justify-between">
          {REPO_URL ? (
            <a href={REPO_URL} rel="noopener noreferrer" className={btnOutline}>
              {ARCH_REPO_LABEL}
            </a>
          ) : (
            <span />
          )}
          <button type="button" onClick={close} className={btnPrimary}>
            {ARCH_CLOSE_CTA}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

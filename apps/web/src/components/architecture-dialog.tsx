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
  ARCH_AI,
  ARCH_BADGES,
  ARCH_CLIENT,
  ARCH_CLOSE_CTA,
  ARCH_CLOSE_LABEL,
  ARCH_DECISIONS,
  ARCH_DECISIONS_TITLE,
  ARCH_DIAGRAM_TAG,
  ARCH_DIAGRAM_TITLE,
  ARCH_INTRO,
  ARCH_REPO_LABEL,
  ARCH_SERVER,
  ARCH_STACK,
  ARCH_STACK_LABEL,
  ARCH_TITLE,
  RECRUITER_CARD_TEXT,
  RECRUITER_CARD_TITLE,
  RECRUITER_TRIGGER_LABEL,
  RECRUITER_TRIGGER_SHORT,
} from '@/lib/architecture-copy';
import { REPO_URL } from '@/lib/config';
import {
  ArrowDownIcon,
  CloseIcon,
  CodeIcon,
  DatabaseIcon,
  LayersIcon,
  MonitorIcon,
  PlayIcon,
  RouteIcon,
  ServerIcon,
  ShieldIcon,
} from './icons';
import { btnLink, btnPrimary } from './ui';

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

const zoneLabel = 'type-label flex items-center gap-2';
const mono = 'numeric text-[0.8125rem]';
const DECISION_STYLE = {
  resilience: { Icon: RouteIcon, color: 'text-primary' },
  privacy: { Icon: ShieldIcon, color: 'text-secondary' },
} as const;

/** Las tres zonas del sistema. Cada zona es un item de lista con su propio encabezado. */
function ArchitectureDiagram({ headingId }: { headingId: string }) {
  return (
    <ol
      aria-labelledby={headingId}
      className="grid gap-3 rounded-card border border-outline-variant bg-surface-container-low p-3 md:grid-cols-12 md:p-4"
    >
      <li className="flex flex-col justify-between gap-3 rounded-card border border-outline-variant bg-surface-container-lowest p-4 md:col-span-3">
        <h4 className={`${zoneLabel} text-primary`}>
          <MonitorIcon className="size-5" />
          {ARCH_CLIENT.label}
        </h4>
        <div className="flex flex-col gap-1">
          <p className="text-title font-semibold">{ARCH_CLIENT.title}</p>
          <p className="flex flex-wrap gap-x-2 text-on-surface">
            {ARCH_CLIENT.apis.map((api) => (
              <code key={api} className={mono}>
                {api}
              </code>
            ))}
          </p>
          <p className="text-[0.875rem] text-on-surface-variant">{ARCH_CLIENT.detail}</p>
        </div>
        <p
          className={`${mono} flex items-center justify-between border-t border-outline-variant pt-2 text-secondary`}
        >
          {ARCH_CLIENT.routes}
          <ArrowDownIcon className="size-4 md:-rotate-90" />
        </p>
      </li>

      <li className="flex flex-col gap-3 rounded-card border border-outline-variant bg-surface-container-lowest p-4 md:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className={`${zoneLabel} text-secondary`}>
            <ServerIcon className="size-5" />
            {ARCH_SERVER.label}
          </h4>
          <span className={`${mono} text-on-surface-variant`}>{ARCH_SERVER.tag}</span>
        </div>
        <ul className="grid grid-cols-2 gap-2">
          {ARCH_SERVER.services.map((service) => (
            <li
              key={service.name}
              className="flex flex-col gap-0.5 rounded-banner border border-outline-variant bg-surface-container-low p-3"
            >
              <code className={`${mono} text-primary`}>{service.name}</code>
              <span className="text-[0.875rem] text-on-surface-variant">{service.detail}</span>
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-banner border border-outline-variant bg-surface-container p-3 text-[0.875rem]">
          <span className="flex items-center gap-2 font-semibold">
            <DatabaseIcon className="size-5 text-secondary" />
            {ARCH_SERVER.database.name}
          </span>
          <span className="text-on-surface-variant">{ARCH_SERVER.database.detail}</span>
        </p>
      </li>

      <li className="flex flex-col gap-3 rounded-card bg-primary p-4 text-on-primary md:col-span-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className={zoneLabel}>
            <RouteIcon className="size-5" />
            {ARCH_AI.label}
          </h4>
          <span className={mono}>{ARCH_AI.tag}</span>
        </div>
        <ol className="flex flex-col gap-1.5">
          {ARCH_AI.providers.map((provider, index) => (
            <li
              key={provider.name}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-banner bg-primary-container px-3 py-2"
            >
              <span className="text-[0.875rem] font-semibold">
                {index + 1}º {provider.name}
              </span>
              <code className={mono}>{provider.models}</code>
            </li>
          ))}
        </ol>
      </li>
    </ol>
  );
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
      <div className="flex flex-col gap-5 p-5 md:p-7">
        <header className="flex items-start justify-between gap-4 border-b border-outline-variant pb-4">
          <div className="flex flex-col gap-2">
            <ul className="flex flex-wrap gap-2">
              {ARCH_BADGES.map((badge, index) => (
                <li
                  key={badge}
                  className={`type-label rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 normal-case tracking-normal ${
                    index === 0 ? 'text-primary' : 'text-secondary'
                  }`}
                >
                  {badge}
                </li>
              ))}
            </ul>
            <h2 id={titleId} className="font-display text-headline-lg text-on-surface">
              {ARCH_TITLE}
            </h2>
            <p id={introId} className="max-w-[70ch] text-body text-on-surface-variant">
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

        <section aria-labelledby={`${titleId}-diagram`} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id={`${titleId}-diagram`} className="type-label text-on-surface-variant">
              {ARCH_DIAGRAM_TITLE}
            </h3>
            <span className={`${mono} text-on-surface-variant`}>{ARCH_DIAGRAM_TAG}</span>
          </div>
          <ArchitectureDiagram headingId={`${titleId}-diagram`} />
        </section>

        <section aria-labelledby={`${titleId}-decisions`}>
          <h3 id={`${titleId}-decisions`} className="sr-only">
            {ARCH_DECISIONS_TITLE}
          </h3>
          <ul className="grid gap-3 md:grid-cols-2">
            {ARCH_DECISIONS.map((decision) => {
              const { Icon, color } = DECISION_STYLE[decision.kind];
              return (
                <li
                  key={decision.title}
                  className="flex items-start gap-3 rounded-card border border-outline-variant p-4"
                >
                  <Icon className={`mt-0.5 size-5 shrink-0 ${color}`} />
                  <span className="flex flex-col gap-1">
                    <span className="font-semibold">{decision.title}</span>
                    <span className="text-[0.875rem] text-on-surface-variant">
                      {decision.detail}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <footer className="flex flex-col gap-4 border-t border-outline-variant pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span id={`${titleId}-stack`} className="sr-only">
              {ARCH_STACK_LABEL}
            </span>
            <ul aria-labelledby={`${titleId}-stack`} className="flex flex-wrap gap-2">
              {ARCH_STACK.map((item) => (
                <li
                  key={item}
                  className={`${mono} rounded-full bg-surface-container px-3 py-1 text-on-surface-variant`}
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {REPO_URL ? (
              <a href={REPO_URL} rel="noopener noreferrer" className={btnLink}>
                <CodeIcon className="size-5" />
                {ARCH_REPO_LABEL}
              </a>
            ) : null}
            <button type="button" onClick={close} className={btnPrimary}>
              <PlayIcon className="size-5" />
              {ARCH_CLOSE_CTA}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}

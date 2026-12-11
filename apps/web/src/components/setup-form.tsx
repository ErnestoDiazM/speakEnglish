'use client';

import { LEVELS, SCENARIOS, type Level, type Scenario } from '@speak/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { useConsent, useSaveTextChoice } from '@/hooks/use-consent';
import {
  CONSENT_ALREADY,
  CONSENT_HELP,
  CONSENT_TITLE,
  DEMO_LINK_LABEL,
  DEMO_LINK_NOTE,
  OPTIONAL_TAG,
  PRIVACY_DETAILS_SUMMARY,
  PRIVACY_GROUP_LABEL,
  REQUIRED_TAG,
  SAVE_HELP,
  SAVE_TITLE,
  START_HINT_BLOCKED,
  START_HINT_BLOCKED_SHORT,
  START_HINT_PRESSED,
  START_HINT_READY,
} from '@/lib/privacy-copy';
import {
  DEFAULT_LEVEL,
  DEFAULT_SCENARIO,
  LEVEL_INFO,
  LEVEL_STEP_LABEL,
  SCENARIO_COUNT_LABEL,
  SCENARIO_INFO,
  practiceHref,
} from '@/lib/scenarios';
import { CheckCircleIcon, MicIcon, PlayIcon } from './icons';
import { PrivacyLink } from './privacy-link';
import { TutorAvatar } from './tutor-avatar';
import { btnOutline, btnPrimary } from './ui';

const rowFocus =
  'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-on-surface';

interface PrivacyCheckboxProps {
  title: string;
  tag: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  describedBy: string;
  required?: boolean;
  /** Resalta el cuadro cuando se intento empezar sin marcar la casilla obligatoria. */
  flagged?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}

/**
 * Casilla de una linea. El input real va sr-only; el cuadro y el tick son decorativos y la
 * animacion (cuadro que se contrae, tick que se dibuja) vive en `.check-mark` de globals.css.
 */
function PrivacyCheckbox({
  title,
  tag,
  checked,
  onChange,
  describedBy,
  required = false,
  flagged = false,
  inputRef,
}: PrivacyCheckboxProps) {
  return (
    <label
      className={`check-row flex min-h-11 cursor-pointer items-center gap-3 rounded-fragment px-2 transition-state hover:bg-surface-container-low ${rowFocus}`}
    >
      <input
        ref={inputRef}
        type="checkbox"
        checked={checked}
        required={required}
        onChange={(event) => onChange(event.target.checked)}
        aria-describedby={describedBy}
        className="sr-only"
      />
      <span aria-hidden="true" className={`check-mark ${flagged ? 'check-mark-flagged' : ''}`}>
        <span className="check-square" />
        <svg viewBox="0 0 24 24" fill="none" focusable="false" className="check-tick">
          <path d="m5 12.5 4.5 4.5L19 7.5" pathLength={1} />
        </svg>
      </span>
      <span className="min-w-0 flex-1 text-base font-medium">{title}</span>
      {/* Con `required` el lector ya anuncia "obligatorio": la etiqueta visible no se repite. */}
      <span
        aria-hidden={required || undefined}
        className={`type-label shrink-0 normal-case tracking-normal ${
          required ? 'text-primary' : 'text-on-surface-variant'
        }`}
      >
        {tag}
      </span>
    </label>
  );
}

/** Titulo de paso numerado ("1 Elige tu nivel"). */
function StepTitle({ id, step, children }: { id?: string; step: number; children: ReactNode }) {
  return (
    <h2 id={id} className="type-label flex items-center gap-2 text-on-surface-variant">
      <span
        aria-hidden="true"
        className="numeric grid size-6 place-items-center rounded-full bg-primary-soft text-primary normal-case tracking-normal"
      >
        {step}
      </span>
      {children}
    </h2>
  );
}

interface SetupFormProps {
  /** Situacion y nivel ya elegidos (al volver desde /practica sin consentimiento). */
  initialScenario?: Scenario;
  initialLevel?: Level;
}

/** Elegir situacion y nivel y arrancar. Todo es estado local hasta pulsar el CTA. */
export function SetupForm({
  initialScenario = DEFAULT_SCENARIO,
  initialLevel = DEFAULT_LEVEL,
}: SetupFormProps) {
  const router = useRouter();
  const [scenario, setScenario] = useState<Scenario>(initialScenario);
  const [level, setLevel] = useState<Level>(initialLevel);
  const consent = useConsent();
  const saveChoice = useSaveTextChoice();
  // La eleccion de guardar nace siempre apagada y solo se persiste al pulsar el CTA.
  const [saveText, setSaveText] = useState(false);
  const { clear: forgetSaveChoice } = saveChoice;
  // Volver al inicio descarta la eleccion anterior: si no, la casilla se veria apagada mientras
  // sessionStorage seguiria diciendo "guardar" (p. ej. al entrar luego por la charla de ejemplo).
  useEffect(() => forgetSaveChoice(), [forgetSaveChoice]);
  const [pressedWithoutConsent, setPressedWithoutConsent] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // "Ya la aceptaste antes" solo si el consentimiento venia guardado, no si lo acaba de marcar.
  const [grantedNow, setGrantedNow] = useState(false);
  const consentInput = useRef<HTMLInputElement>(null);
  const blocked = !consent.granted;

  function start(event: FormEvent) {
    event.preventDefault();
    if (blocked) {
      setPressedWithoutConsent(true);
      consentInput.current?.focus();
      return;
    }
    if (saveText) saveChoice.save();
    else saveChoice.clear();
    router.push(practiceHref(scenario, level));
  }

  function changeConsent(checked: boolean) {
    if (checked) consent.grant();
    else consent.withdraw();
    setGrantedNow(checked);
    setPressedWithoutConsent(false);
  }

  return (
    <form onSubmit={start} noValidate className="flex flex-col gap-8">
      <div role="radiogroup" aria-labelledby="scenario-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="scenario-title" className="type-label text-on-surface-variant">
            Situación
          </h2>
          <span className="text-[0.875rem] text-on-surface-variant">{SCENARIO_COUNT_LABEL}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {SCENARIOS.map((id) => {
            const info = SCENARIO_INFO[id];
            return (
              <label
                key={id}
                className={`group flex cursor-pointer flex-col gap-3 rounded-card border border-outline-variant bg-surface-container-lowest p-[17px] transition-state hover:bg-primary-soft has-checked:border-2 has-checked:border-primary has-checked:bg-primary-soft has-checked:p-4 ${rowFocus}`}
              >
                <input
                  type="radio"
                  name="escenario"
                  value={id}
                  checked={scenario === id}
                  onChange={() => setScenario(id)}
                  className="sr-only"
                />
                <span className="flex flex-1 items-start gap-3">
                  <TutorAvatar name={info.character} className="group-has-checked:bg-primary" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-title font-semibold group-has-checked:text-primary">
                        {info.label}
                      </span>
                      <CheckCircleIcon className="mt-0.5 hidden size-5 shrink-0 text-primary group-has-checked:block" />
                    </span>
                    <span className="text-[0.9375rem] text-on-surface-variant">{info.blurb}</span>
                  </span>
                </span>
                <span className="type-label border-t border-outline-variant pt-3 text-on-surface-variant normal-case tracking-normal group-has-checked:text-primary">
                  {info.character} · {info.role}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-6 rounded-card border border-outline-variant bg-surface-container-lowest p-4 md:p-6">
        <div role="radiogroup" aria-labelledby="level-title" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <StepTitle id="level-title" step={1}>
              {LEVEL_STEP_LABEL}
            </StepTitle>
            <p
              aria-live="polite"
              className="text-[0.875rem] text-on-surface-variant first-letter:uppercase"
            >
              {LEVEL_INFO[level].description}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {LEVELS.map((id) => (
              <label
                key={id}
                className={`flex min-h-11 cursor-pointer flex-col items-center justify-center gap-x-1 rounded-banner border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-center text-[0.875rem] leading-tight font-semibold sm:flex-row sm:text-[0.9375rem] transition-state hover:bg-primary-soft has-checked:border-2 has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary ${rowFocus}`}
              >
                <input
                  type="radio"
                  name="nivel"
                  value={id}
                  checked={level === id}
                  onChange={() => setLevel(id)}
                  className="sr-only"
                />
                <span className="numeric">{id}</span>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span>{LEVEL_INFO[id].name}</span>
              </label>
            ))}
          </div>
        </div>

        <fieldset aria-labelledby="privacy-title" className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StepTitle id="privacy-title" step={2}>
              {PRIVACY_GROUP_LABEL}
            </StepTitle>
            <button
              type="button"
              aria-expanded={detailsOpen}
              aria-controls="privacy-details"
              onClick={() => setDetailsOpen((open) => !open)}
              className="inline-flex min-h-11 items-center text-[0.875rem] font-medium text-secondary underline underline-offset-4"
            >
              {PRIVACY_DETAILS_SUMMARY}
            </button>
          </div>
          <div
            className={`flex flex-col rounded-banner border bg-primary-soft p-1 ${
              pressedWithoutConsent && blocked
                ? 'border-2 border-primary'
                : 'border-outline-variant'
            }`}
          >
            <PrivacyCheckbox
              title={CONSENT_TITLE}
              tag={REQUIRED_TAG}
              checked={consent.granted}
              onChange={changeConsent}
              describedBy="consent-help"
              required
              flagged={pressedWithoutConsent && blocked}
              inputRef={consentInput}
            />
            <PrivacyCheckbox
              title={SAVE_TITLE}
              tag={OPTIONAL_TAG}
              checked={saveText}
              onChange={setSaveText}
              describedBy="save-text-help"
            />
          </div>
          {/* Siempre en el DOM: describen las casillas aunque el bloque este plegado. */}
          <div
            id="privacy-details"
            hidden={!detailsOpen}
            className="flex flex-col gap-2 text-[0.875rem] text-on-surface-variant"
          >
            <p id="consent-help">
              {CONSENT_HELP}
              {consent.granted && !grantedNow ? ` ${CONSENT_ALREADY}` : null}
            </p>
            <p id="save-text-help">{SAVE_HELP}</p>
            <p>
              <PrivacyLink />
            </p>
          </div>
        </fieldset>

        <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 bg-surface-container-lowest px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:static md:m-0 md:p-0">
          <p
            id="start-hint"
            role="status"
            className={`text-[0.875rem] ${
              pressedWithoutConsent && blocked
                ? 'font-medium text-on-surface'
                : 'text-on-surface-variant'
            }`}
          >
            {!blocked ? (
              START_HINT_READY
            ) : pressedWithoutConsent ? (
              START_HINT_PRESSED
            ) : (
              <>
                <span className="md:hidden">{START_HINT_BLOCKED_SHORT}</span>
                <span className="hidden md:inline">{START_HINT_BLOCKED}</span>
              </>
            )}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="submit"
              aria-disabled={blocked}
              aria-describedby="start-hint"
              className={btnPrimary}
            >
              <MicIcon className="size-5" />
              Empezar a practicar
            </button>
            <Link href={practiceHref(scenario, level, { demo: true })} className={btnOutline}>
              <PlayIcon className="size-5" />
              {DEMO_LINK_LABEL}
              <span className="sr-only"> {DEMO_LINK_NOTE}</span>
            </Link>
          </div>
        </div>
      </div>
    </form>
  );
}

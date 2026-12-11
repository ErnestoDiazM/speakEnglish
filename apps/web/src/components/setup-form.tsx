'use client';

import { LEVELS, SCENARIOS, type Level, type Scenario } from '@speak/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react';
import { useConsent, useSaveTextChoice } from '@/hooks/use-consent';
import {
  CONSENT_ALREADY,
  CONSENT_HELP,
  CONSENT_TITLE,
  DEMO_LINK_LABEL,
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
  SCENARIO_INFO,
  practiceHref,
} from '@/lib/scenarios';
import { CheckIcon } from './icons';
import { PrivacyLink } from './privacy-link';
import { TutorAvatar } from './tutor-avatar';
import { btnPrimary } from './ui';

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
        <h2 id="scenario-title" className="type-label text-on-surface-variant">
          Situación
        </h2>
        {SCENARIOS.map((id) => {
          const info = SCENARIO_INFO[id];
          return (
            <label
              key={id}
              className={`group flex cursor-pointer items-center gap-4 rounded-row border border-outline bg-surface-container-low p-[17px] transition-state hover:bg-surface-container-lowest has-checked:border-2 has-checked:border-primary has-checked:bg-surface-container-lowest has-checked:p-4 ${rowFocus}`}
            >
              <input
                type="radio"
                name="escenario"
                value={id}
                checked={scenario === id}
                onChange={() => setScenario(id)}
                className="sr-only"
              />
              <TutorAvatar name={info.character} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-title font-semibold">{info.label}</span>
                <span className="text-[0.9375rem] text-on-surface-variant">{info.blurb}</span>
                <span className="type-label mt-1 text-on-surface-variant normal-case tracking-normal">
                  {info.character} · {info.role}
                </span>
              </span>
              <CheckIcon className="hidden size-6 shrink-0 text-primary group-has-checked:block" />
            </label>
          );
        })}
      </div>

      <div role="radiogroup" aria-labelledby="level-title" className="flex flex-col gap-3">
        <h2 id="level-title" className="type-label text-on-surface-variant">
          Nivel
        </h2>
        <div className="flex flex-wrap gap-2">
          {LEVELS.map((id) => (
            <label
              key={id}
              className={`inline-flex min-h-11 min-w-16 cursor-pointer items-center justify-center rounded-full border border-outline bg-surface-container px-5 text-base font-semibold transition-state hover:bg-surface-container-low has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary ${rowFocus}`}
            >
              <input
                type="radio"
                name="nivel"
                value={id}
                checked={level === id}
                onChange={() => setLevel(id)}
                className="sr-only"
              />
              {id}
            </label>
          ))}
        </div>
        <p aria-live="polite" className="text-[0.9375rem] text-on-surface-variant">
          {level} · {LEVEL_INFO[level].name}: {LEVEL_INFO[level].description}
        </p>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-1">
        <legend className="type-label mb-2 text-on-surface-variant">{PRIVACY_GROUP_LABEL}</legend>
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
        <details className="px-2 text-[0.875rem] text-on-surface-variant">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 font-medium text-secondary underline underline-offset-4">
            {PRIVACY_DETAILS_SUMMARY}
          </summary>
          <div className="flex flex-col gap-2 pb-2">
            <p id="consent-help">
              {CONSENT_HELP}
              {consent.granted && !grantedNow ? ` ${CONSENT_ALREADY}` : null}
            </p>
            <p id="save-text-help">{SAVE_HELP}</p>
            <p>
              <PrivacyLink />
            </p>
          </div>
        </details>
      </fieldset>

      <div className="flex flex-col gap-3">
        <div className="sticky bottom-0 -mx-4 bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:static md:m-0 md:p-0">
          <p
            id="start-hint"
            role="status"
            className={`mb-2 text-[0.875rem] md:text-[0.9375rem] ${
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
          <button
            type="submit"
            aria-disabled={blocked}
            aria-describedby="start-hint"
            className={`${btnPrimary} w-full md:w-auto`}
          >
            Empezar a practicar
          </button>
        </div>
        <Link
          href={practiceHref(scenario, level, { demo: true })}
          className="inline-flex min-h-11 items-center justify-center self-center text-[0.9375rem] font-medium text-secondary underline underline-offset-4 md:justify-start md:self-start"
        >
          {DEMO_LINK_LABEL}
        </Link>
      </div>
    </form>
  );
}

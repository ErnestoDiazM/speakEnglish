'use client';

import { LEVELS, SCENARIOS, type Level, type Scenario } from '@speak/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  DEFAULT_LEVEL,
  DEFAULT_SCENARIO,
  LEVEL_INFO,
  SCENARIO_INFO,
  practiceHref,
} from '@/lib/scenarios';
import { CheckIcon } from './icons';
import { TutorAvatar } from './tutor-avatar';
import { btnPrimary } from './ui';

const rowFocus =
  'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-on-surface';

/** Elegir situacion y nivel y arrancar. Todo es estado local hasta pulsar el CTA. */
export function SetupForm() {
  const router = useRouter();
  const [scenario, setScenario] = useState<Scenario>(DEFAULT_SCENARIO);
  const [level, setLevel] = useState<Level>(DEFAULT_LEVEL);

  function start(event: FormEvent) {
    event.preventDefault();
    router.push(practiceHref(scenario, level));
  }

  return (
    <form onSubmit={start} className="flex flex-col gap-8">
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

      <div className="sticky bottom-0 -mx-4 bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:static md:m-0 md:p-0">
        <button type="submit" className={`${btnPrimary} w-full md:w-auto`}>
          Empezar a practicar
        </button>
      </div>
    </form>
  );
}

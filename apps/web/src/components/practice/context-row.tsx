import type { ScenarioInfo } from '@/lib/scenarios';
import { SUGGESTED_TURNS } from '@/lib/limits';
import { ChatIcon } from '../icons';
import { shell } from '../ui';

interface ContextRowProps {
  info: ScenarioInfo;
  /** Turnos enviados con exito. */
  completedTurns: number;
}

/** "Situacion: Charla casual · con Jamie" y el contador sugerido "TURNO 2 DE 8" (no bloquea). */
export function ContextRow({ info, completedTurns }: ContextRowProps) {
  const turn = completedTurns + 1;
  const reached = completedTurns >= SUGGESTED_TURNS;
  return (
    <div className="border-b border-outline-variant bg-background">
      <div className={`${shell} flex flex-wrap items-center gap-x-4 gap-y-1 py-2`}>
        <p className="flex min-w-0 items-center gap-2 text-[0.9375rem] text-on-surface-variant">
          <ChatIcon className="size-5 shrink-0" />
          <span>
            <span className="hidden sm:inline">Situación: </span>
            {info.label} · con {info.character}
          </span>
        </p>
        <p className="numeric type-label ml-auto text-on-surface-variant">
          {reached ? `Turno ${turn}` : `Turno ${turn} de ${SUGGESTED_TURNS}`}
        </p>
        {reached ? (
          <p className="basis-full text-[0.8125rem] text-on-surface-variant">
            Ya puedes ver tu resumen
          </p>
        ) : null}
      </div>
    </div>
  );
}

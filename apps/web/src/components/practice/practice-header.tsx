import type { Level } from '@speak/shared';
import { btnOutline, btnPrimary } from '../ui';
import { Header } from '../header';

interface PracticeHeaderProps {
  level: Level;
  demo: boolean;
  /** Se paso el turno sugerido: "Terminar charla" se vuelve el boton principal. */
  emphasizeFinish: boolean;
  onFinish: () => void;
}

export function PracticeHeader({ level, demo, emphasizeFinish, onFinish }: PracticeHeaderProps) {
  return (
    <Header>
      <span className="hidden font-display text-headline-md text-on-surface-variant sm:inline">
        / {demo ? 'Charla de ejemplo' : 'Charla en vivo'}
      </span>
      <div className="ml-auto flex items-center gap-2">
        <span className="type-label inline-flex min-h-8 items-center rounded-full border border-outline px-3 text-on-surface-variant">
          Nivel {level}
        </span>
        <button
          type="button"
          onClick={onFinish}
          className={`${emphasizeFinish ? btnPrimary : btnOutline} px-4! text-[0.9375rem]`}
        >
          Terminar charla
        </button>
      </div>
    </Header>
  );
}

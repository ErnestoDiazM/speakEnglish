import type { Corrections } from '@speak/shared';
import { CheckIcon, VolumeIcon } from '../icons';
import { btnPill } from '../ui';

export const cardId = (exchangeId: string, index: number): string =>
  `${exchangeId}-ajuste-${index}`;

interface CorrectionCardsProps {
  exchangeId: string;
  corrections: Corrections | null | undefined;
  onListen: (text: string) => void;
  canListen: boolean;
}

const card = 'rounded-card border border-outline-variant bg-surface-container-lowest p-4';

/** Una tarjeta por cambio (max. 5), o una tarjeta positiva si no hubo ajustes. */
export function CorrectionCards({
  exchangeId,
  corrections,
  onListen,
  canListen,
}: CorrectionCardsProps) {
  if (!corrections) return null;

  if (corrections.isCorrect || corrections.changes.length === 0) {
    return (
      <div className={`${card} animate-surface-enter flex items-center gap-3 sm:col-span-2`}>
        <CheckIcon className="size-6 shrink-0 text-secondary" />
        <div>
          <p className="type-label text-secondary">Se entendió perfecto</p>
          <p className="text-[0.9375rem] text-on-surface-variant">Sin ajustes en este turno</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {corrections.changes.map((change, index) => (
        <CorrectionCard
          key={index}
          id={cardId(exchangeId, index)}
          index={index}
          change={change}
          onListen={onListen}
          canListen={canListen}
        />
      ))}
    </>
  );
}

interface CorrectionCardProps {
  id: string;
  index: number;
  change: Corrections['changes'][number];
  onListen: (text: string) => void;
  canListen: boolean;
}

/** Tarjeta de un ajuste; tambien la usa el resumen de la sesion. */
export function CorrectionCard({ id, index, change, onListen, canListen }: CorrectionCardProps) {
  return (
    <article id={id} tabIndex={-1} className={`${card} animate-surface-enter flex flex-col gap-2`}>
      <p className="type-label text-on-surface-variant">Ajuste {index + 1}</p>
      {change.from ? (
        <p lang="en" className="text-on-surface-variant line-through decoration-2">
          {change.from}
        </p>
      ) : null}
      <p lang="en" className="text-base">
        <span className="rounded-fragment bg-secondary-container px-1.5 font-semibold text-on-secondary-container underline decoration-2 underline-offset-4">
          {change.to}
        </span>
      </p>
      <p className="text-[0.9375rem] text-on-surface-variant">{change.explanation}</p>
      {canListen && change.to ? (
        <button
          type="button"
          onClick={() => onListen(change.to)}
          aria-label={`Oír «${change.to}»`}
          className={`${btnPill} mt-1 w-fit`}
        >
          <VolumeIcon className="size-5" />
          <span className="type-label text-on-surface">Oír</span>
        </button>
      ) : null}
    </article>
  );
}

import type { CorrectionChange } from '@speak/shared';
import { splitByChanges } from '@/lib/highlight';
import { cardId } from './correction-cards';

interface HighlightedTextProps {
  text: string;
  exchangeId: string;
  changes: readonly CorrectionChange[];
  onJump: (cardId: string) => void;
}

/**
 * La frase del alumno con cada `from` marcado como boton. Se renderiza con nodos de texto de
 * React (nunca HTML): el contenido del usuario y del modelo no se interpreta.
 */
export function HighlightedText({ text, exchangeId, changes, onJump }: HighlightedTextProps) {
  const segments = splitByChanges(
    text,
    changes.map((change) => change.from),
  );
  return (
    <>
      {segments.map((segment, index) =>
        segment.type === 'text' ? (
          <span key={index}>{segment.text}</span>
        ) : (
          <button
            key={index}
            type="button"
            aria-label={`Ajuste ${segment.changeIndex + 1}: «${segment.text}». Ir a la explicación`}
            onClick={() => onJump(cardId(exchangeId, segment.changeIndex))}
            className="rounded-fragment bg-error-container px-1 text-on-error-container line-through decoration-2 transition-state hover:brightness-95"
          >
            {segment.text}
          </button>
        ),
      )}
    </>
  );
}

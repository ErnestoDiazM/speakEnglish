import type { Exchange } from '@/lib/exchange';
import { UserAvatar } from '../tutor-avatar';
import { btnOutline } from '../ui';
import { HighlightedText } from './highlighted-text';
import { OwnVoiceButton } from './own-voice-button';

interface UserTurnProps {
  exchange: Exchange;
  onJump: (cardId: string) => void;
  onRetry: (id: string) => void;
  onBeforePlay: () => void;
  /** Se puede reintentar ahora (no hay otro turno en vuelo ni cooldown). */
  canRetry: boolean;
}

const SOURCE_LABEL = {
  typed: 'Escrito',
  transcribed: 'Tu transcripción',
  dictated: 'Tu transcripción',
} as const;

export function UserTurn({ exchange, onJump, onRetry, onBeforePlay, canRetry }: UserTurnProps) {
  const failed = exchange.status === 'failed';
  const changes = exchange.corrections?.changes ?? [];
  return (
    <article className="animate-surface-enter flex gap-4" aria-label="Tu turno">
      <UserAvatar />
      <div className={`min-w-0 flex-1 ${failed ? 'border-l-2 border-outline pl-4' : ''}`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-title font-semibold">Tu turno</span>
          <span className="type-label text-on-surface-variant">
            {SOURCE_LABEL[exchange.source]}
          </span>
          {exchange.audio ? (
            <OwnVoiceButton audio={exchange.audio} onBeforePlay={onBeforePlay} />
          ) : null}
        </div>
        <p lang="en" className="mt-2 max-w-[65ch] text-body">
          <HighlightedText
            text={exchange.userText}
            exchangeId={exchange.id}
            changes={changes}
            onJump={onJump}
          />
        </p>
        {failed ? (
          <p className="mt-2 flex flex-wrap items-center gap-3 text-[0.9375rem] text-on-surface-variant">
            No se envió
            <button
              type="button"
              onClick={() => onRetry(exchange.id)}
              aria-disabled={!canRetry}
              className={btnOutline}
            >
              Reintentar
            </button>
          </p>
        ) : null}
      </div>
    </article>
  );
}

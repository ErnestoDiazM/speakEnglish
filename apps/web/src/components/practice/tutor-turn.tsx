import type { Exchange } from '@/lib/exchange';
import { formatLocalTime } from '@/lib/format';
import { ReplayIcon, VolumeIcon, VolumeOffIcon } from '../icons';
import { TutorAvatar } from '../tutor-avatar';
import { btnOutline, btnPill } from '../ui';
import { CorrectionCards } from './correction-cards';

export interface SpeechControls {
  supported: boolean;
  muted: boolean;
  speaking: boolean;
  speedLabel: string;
  onRepeat: (text: string) => void;
  onToggleMuted: () => void;
  onCycleSpeed: () => void;
}

interface TutorTurnProps {
  exchange: Exchange;
  character: string;
  demo: boolean;
  isLast: boolean;
  speech: SpeechControls;
  onListen: (text: string) => void;
  onRetry: (id: string) => void;
  canRetry: boolean;
}

function TypingDots({ character }: { character: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-[0.9375rem] text-on-surface-variant">
      <span aria-hidden="true" className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="animate-dot size-2 rounded-full bg-on-surface-variant"
            style={{ animationDelay: `${i * 160}ms` }}
          />
        ))}
      </span>
      {character} está escribiendo
    </p>
  );
}

export function TutorTurn({
  exchange,
  character,
  demo,
  isLast,
  speech,
  onListen,
  onRetry,
  canRetry,
}: TutorTurnProps) {
  const { status, tutorText } = exchange;
  if (status === 'failed') return null;

  const complete = status === 'complete';
  const long = tutorText.length > 160;
  return (
    <article className="animate-surface-enter flex gap-4" aria-label={`Respuesta de ${character}`}>
      <TutorAvatar name={character} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-title font-semibold">{character}</span>
          <span className="type-label text-on-surface-variant">
            {demo ? 'Ejemplo · no es IA en vivo' : 'Voz IA · respuesta en vivo'}
          </span>
          <time className="numeric text-[0.8125rem] text-on-surface-variant">
            {formatLocalTime(exchange.startedAt)}
          </time>
        </div>

        {status === 'waiting' ? (
          <div className="mt-2">
            <TypingDots character={character} />
          </div>
        ) : (
          <blockquote
            lang="en"
            className={`mt-2 max-w-[40ch] border-l-2 border-primary pl-4 font-display text-on-surface ${
              long ? 'text-headline-md' : 'text-headline-lg'
            }`}
          >
            “{tutorText}
            {complete ? '”' : null}
            {status === 'streaming' ? (
              <span
                aria-hidden="true"
                className="animate-caret ml-1 inline-block h-[0.9em] w-[0.5em] translate-y-[0.1em] bg-primary"
              />
            ) : null}
          </blockquote>
        )}

        {status === 'cut' ? (
          <p className="mt-2 flex flex-wrap items-center gap-3 text-[0.9375rem] text-on-surface-variant">
            La respuesta se cortó.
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

        {complete && speech.supported ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => speech.onRepeat(tutorText)} className={btnPill}>
              <ReplayIcon className="size-5" />
              Repetir
            </button>
            {isLast ? (
              <>
                <button
                  type="button"
                  onClick={speech.onCycleSpeed}
                  aria-label={`Velocidad de la voz: ${speech.speedLabel}. Cambiar`}
                  className={`${btnPill} numeric`}
                >
                  {speech.speedLabel}
                </button>
                <button
                  type="button"
                  onClick={speech.onToggleMuted}
                  aria-pressed={speech.muted}
                  className={btnPill}
                >
                  {speech.muted ? (
                    <VolumeOffIcon className="size-5" />
                  ) : (
                    <VolumeIcon className="size-5" />
                  )}
                  {speech.muted ? 'Activar voz' : 'Silenciar voz'}
                </button>
                {speech.speaking ? (
                  <span className="type-label text-on-surface-variant">Leyendo</span>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}

        {exchange.corrections !== undefined ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <CorrectionCards
              exchangeId={exchange.id}
              corrections={exchange.corrections}
              onListen={onListen}
              canListen={speech.supported}
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}

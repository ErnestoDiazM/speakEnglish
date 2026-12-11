import type { Exchange } from '@/lib/exchange';
import type { ScenarioInfo } from '@/lib/scenarios';
import { focusById } from '@/lib/dom';
import { TutorAvatar } from '../tutor-avatar';
import { TutorTurn, type SpeechControls } from './tutor-turn';
import { UserTurn } from './user-turn';

interface ConversationProps {
  exchanges: readonly Exchange[];
  info: ScenarioInfo;
  demo: boolean;
  speech: SpeechControls;
  canRetry: boolean;
  onRetry: (id: string) => void;
  onListen: (text: string) => void;
  onBeforePlayOwnVoice: () => void;
  onUseStarter: (text: string) => void;
}

/** Tarjeta inicial del personaje (si no hay turnos) y la lista de turnos. */
export function Conversation(props: ConversationProps) {
  const { exchanges, info, demo, speech } = props;
  return (
    <>
      {exchanges.length === 0 ? (
        <div className="animate-surface-enter flex gap-4 rounded-card border border-outline-variant bg-surface-container-lowest p-4">
          <TutorAvatar name={info.character} />
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-title font-semibold">{info.intro}</p>
            <p className="text-[0.9375rem] text-on-surface-variant">
              {demo
                ? 'Este es un ejemplo con respuestas guardadas. Envía la frase de abajo para verlo.'
                : 'Habla o escribe en inglés. Te respondo y te corrijo en español.'}
            </p>
            {demo ? null : (
              <button
                type="button"
                onClick={() => props.onUseStarter(info.starter)}
                className="flex w-fit max-w-full flex-col items-start gap-0.5 rounded-banner border border-outline bg-surface-container px-4 py-2 text-left text-[0.9375rem] font-medium transition-state hover:bg-surface-container-low"
              >
                <span className="type-label text-on-surface-variant">Prueba con</span>
                <span lang="en">“{info.starter}”</span>
              </button>
            )}
          </div>
        </div>
      ) : null}
      {exchanges.map((exchange, index) => (
        <div key={exchange.id} data-exchange={exchange.id} className="flex flex-col gap-6">
          <UserTurn
            exchange={exchange}
            onJump={focusById}
            onRetry={props.onRetry}
            onBeforePlay={props.onBeforePlayOwnVoice}
            canRetry={props.canRetry}
          />
          <TutorTurn
            exchange={exchange}
            character={info.character}
            demo={demo}
            isLast={index === exchanges.length - 1}
            speech={speech}
            onListen={props.onListen}
            onRetry={props.onRetry}
            canRetry={props.canRetry}
          />
        </div>
      ))}
    </>
  );
}

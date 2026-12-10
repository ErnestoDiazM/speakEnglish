import type { VoiceStatus } from '@/hooks/use-voice-input';
import { MicIcon, StopIcon } from '../icons';

interface RecordButtonProps {
  status: VoiceStatus;
  /** Motivo por el que no se puede grabar ahora (aria-disabled, sigue enfocable). */
  disabledReason: string | null;
  reasonId: string;
  onClick: () => void;
}

const LABEL: Record<VoiceStatus, string> = {
  idle: 'Grabar',
  recording: 'Detener',
  processing: 'Transcribiendo',
  listening: 'Detener',
};

export function RecordButton({ status, disabledReason, reasonId, onClick }: RecordButtonProps) {
  const capturing = status === 'recording' || status === 'listening';
  const blocked = status === 'processing' || (status === 'idle' && Boolean(disabledReason));
  return (
    <span className="relative inline-flex size-14 shrink-0">
      {capturing ? (
        <span
          aria-hidden="true"
          className="animate-record-ring absolute inset-0 rounded-full bg-primary"
        />
      ) : null}
      <button
        type="button"
        onClick={() => !blocked && onClick()}
        aria-label={LABEL[status]}
        aria-disabled={blocked}
        aria-busy={status === 'processing'}
        aria-describedby={disabledReason ? reasonId : undefined}
        className={`on-primary-focus relative inline-flex size-14 items-center justify-center rounded-full border transition-state active:scale-95 ${
          blocked
            ? 'border-outline bg-surface-container text-on-surface-variant'
            : 'border-primary bg-primary text-on-primary hover:bg-primary-container'
        }`}
      >
        {status === 'processing' ? (
          <span aria-hidden="true" className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="animate-dot size-1.5 rounded-full bg-on-surface-variant"
                style={{ animationDelay: `${i * 160}ms` }}
              />
            ))}
          </span>
        ) : capturing ? (
          <StopIcon className="size-6" />
        ) : (
          <MicIcon className="size-7" />
        )}
      </button>
    </span>
  );
}

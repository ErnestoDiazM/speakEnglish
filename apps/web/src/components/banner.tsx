import type { ReactNode } from 'react';
import { InfoIcon, LightbulbIcon } from './icons';
import { btnOutline } from './ui';

interface BannerProps {
  /** 'alert' bloquea o pide atencion; 'status' es informativo o lleva cuenta atras. */
  tone: 'alert' | 'status';
  /** 'system': avisos de cuota/red (surface-container). 'hint': ayuda del tutor (secondary-container). */
  variant?: 'system' | 'hint';
  children: ReactNode;
  action?: { label: string; onClick: () => void };
  className?: string;
}

/**
 * Aviso del sistema (cuota, red): fondo surface-container y barra secondary, para no insinuar
 * que el alumno se equivoco. Siempre ofrece una accion.
 */
export function Banner({
  tone,
  variant = 'system',
  children,
  action,
  className = '',
}: BannerProps) {
  const hint = variant === 'hint';
  const Icon = hint ? LightbulbIcon : InfoIcon;
  return (
    <div
      role={tone === 'alert' ? 'alert' : 'status'}
      className={`animate-surface-enter flex flex-wrap items-center gap-x-3 gap-y-2 rounded-banner border-l-4 border-secondary px-4 py-3 ${
        hint ? 'bg-secondary-container text-on-surface' : 'bg-surface-container'
      } ${className}`}
    >
      <Icon className={`size-6 shrink-0 ${hint ? 'text-on-surface' : 'text-secondary'}`} />
      <div className="min-w-0 flex-1 basis-60 text-[0.9375rem]">{children}</div>
      {action ? (
        <button type="button" onClick={action.onClick} className={btnOutline}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

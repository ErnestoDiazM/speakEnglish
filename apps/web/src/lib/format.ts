/** 8 -> "0:08". */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function formatLocalTime(timestamp: number): string {
  return new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(timestamp);
}

/** Espera legible: "12 s" hasta 2 minutos; luego "59 min" (redondeado hacia arriba). */
export function formatWait(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  return seconds < 120 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`;
}

/** Instante (epoch ms) dentro de `seconds` segundos. */
export const afterSeconds = (seconds: number): number => Date.now() + seconds * 1000;

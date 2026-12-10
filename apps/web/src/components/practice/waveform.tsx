const BARS = 10;

/**
 * Forma de onda DECORATIVA de 10 barras (aria-hidden). No mide el volumen: solo indica que se
 * esta capturando. Quieta en reposo y, con prefers-reduced-motion, con alturas fijas.
 */
export function Waveform({ active }: { active: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-8 items-center gap-1">
      {Array.from({ length: BARS }, (_, i) => (
        <span
          key={i}
          className={`animate-wave h-full w-1 origin-center rounded-full bg-primary ${
            active ? '' : '[animation-play-state:paused]'
          }`}
          style={{
            animationDelay: `${i * 90}ms`,
            transform: `scaleY(${active ? 0.3 : 0.25 + ((i * 37) % 5) * 0.12})`,
          }}
        />
      ))}
    </span>
  );
}

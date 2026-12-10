/** Monograma propio (sin imagenes): la inicial del personaje sobre primary-container. */
export function TutorAvatar({ name, className = '' }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-container font-display text-2xl leading-none text-on-primary ${className}`}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

export function UserAvatar({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`type-label inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant ${className}`}
    >
      Tú
    </span>
  );
}

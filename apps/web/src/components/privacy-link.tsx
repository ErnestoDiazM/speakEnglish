import Link from 'next/link';
import { Fragment } from 'react';
import {
  EMAIL_TOKEN,
  NEW_TAB_NOTE,
  PRIVACY_CONTACT_EMAIL,
  PRIVACY_LINK_LABEL,
  PRIVACY_PATH,
} from '@/lib/privacy-copy';

const linkClass = 'text-secondary underline underline-offset-4';

/** Enlace a la politica en pestana nueva (el formulario de inicio es estado local y no debe perderse). */
export function PrivacyLink({ className = '' }: { className?: string }) {
  return (
    <Link
      href={PRIVACY_PATH}
      target="_blank"
      rel="noopener noreferrer"
      className={`${linkClass} ${className}`.trim()}
    >
      {PRIVACY_LINK_LABEL}
      <span className="sr-only"> {NEW_TAB_NOTE}</span>
    </Link>
  );
}

/** `mailto:` si el valor es un correo real; mientras sea un marcador se muestra como texto plano. */
export function ContactEmail() {
  if (!PRIVACY_CONTACT_EMAIL.includes('@')) return <>{PRIVACY_CONTACT_EMAIL}</>;
  return (
    <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} className={linkClass}>
      {PRIVACY_CONTACT_EMAIL}
    </a>
  );
}

/** Texto con el token `{correo}` reemplazado por el correo de contacto. */
export function WithContact({ text }: { text: string }) {
  const parts = text.split(EMAIL_TOKEN);
  return (
    <>
      {parts.map((part, index) => (
        // El orden de las partes es fijo: el indice es una clave estable.
        <Fragment key={index}>
          {index > 0 ? <ContactEmail /> : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}

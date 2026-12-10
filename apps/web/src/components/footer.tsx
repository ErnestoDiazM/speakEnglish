import Link from 'next/link';
import { FOOTER_PRIVACY_LABEL, POLICY_VERSION_LABEL, PRIVACY_PATH } from '@/lib/privacy-copy';

/** Pie con el enlace a la politica. Solo en `/` y `/privacidad`, no en la pantalla de practica. */
export function Footer() {
  return (
    <footer className="border-t border-outline-variant">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 text-[0.9375rem] md:px-8">
        <Link
          href={PRIVACY_PATH}
          className="inline-flex min-h-11 items-center text-secondary underline underline-offset-4"
        >
          {FOOTER_PRIVACY_LABEL}
        </Link>
        <span className="text-on-surface-variant">{POLICY_VERSION_LABEL}</span>
      </div>
    </footer>
  );
}

import { DEVELOPER_URL } from '@/lib/config';
import { ArrowUpRightIcon } from './icons';

/** "Desarrollado por EasySolutions": enlace al perfil del autor; en movil solo la marca. */
export function DevelopedBy() {
  return (
    <a
      href={DEVELOPER_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-4 text-[0.9375rem] text-on-surface-variant transition-state hover:bg-surface-container-low"
    >
      <span className="hidden sm:inline">Desarrollado por</span>
      <span className="font-semibold text-primary">EasySolutions</span>
      <ArrowUpRightIcon className="size-4" />
      <span className="sr-only">(se abre en otra pestaña)</span>
    </a>
  );
}

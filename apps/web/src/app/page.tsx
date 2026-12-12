import { ArchitectureCard, ArchitectureProvider } from '@/components/architecture-dialog';
import { Footer } from '@/components/footer';
import { DevelopedBy } from '@/components/developed-by';
import { Header } from '@/components/header';
import { CodeIcon } from '@/components/icons';
import { PrivacyLink } from '@/components/privacy-link';
import { SetupForm } from '@/components/setup-form';
import { btnLink } from '@/components/ui';
import { REPO_LINK_LABEL } from '@/lib/architecture-copy';
import { REPO_URL } from '@/lib/config';
import { HOME_NOTICE_BEFORE } from '@/lib/privacy-copy';
import { parseLevel, parseScenario } from '@/lib/scenarios';

/** `searchParams` es una Promise en Next 16. Situacion y nivel llegan al volver desde /practica. */
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialScenario = parseScenario(params.escenario) ?? undefined;
  const initialLevel = parseLevel(params.nivel) ?? undefined;
  return (
    <ArchitectureProvider>
      <Header>
        <DevelopedBy />
      </Header>
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 md:grid-cols-12 md:gap-12 md:px-8 md:py-16">
        <section className="flex flex-col gap-5 md:col-span-5">
          <h1 className="font-display text-display text-on-surface">Habla inglés en voz alta.</h1>
          <p className="max-w-[40ch] text-body text-on-surface-variant">
            Elige una situación. El personaje responde en inglés y te corrige en español.
          </p>
          <ArchitectureCard />
          <p className="max-w-[40ch] text-[0.9375rem] text-on-surface-variant">
            {HOME_NOTICE_BEFORE} <PrivacyLink />.
          </p>
          {REPO_URL ? (
            <a href={REPO_URL} rel="noopener noreferrer" className={`${btnLink} w-fit`}>
              <CodeIcon className="size-5" />
              {REPO_LINK_LABEL}
            </a>
          ) : null}
        </section>
        <section className="md:col-span-7">
          <SetupForm initialScenario={initialScenario} initialLevel={initialLevel} />
        </section>
      </main>
      <Footer />
    </ArchitectureProvider>
  );
}

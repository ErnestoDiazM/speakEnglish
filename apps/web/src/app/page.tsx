import { Header } from '@/components/header';
import { SetupForm } from '@/components/setup-form';
import { REPO_URL } from '@/lib/config';

export default function HomePage() {
  return (
    <>
      <Header />
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 md:grid-cols-12 md:gap-12 md:px-8 md:py-16">
        <section className="flex flex-col gap-5 md:col-span-5">
          <h1 className="font-display text-display text-on-surface">Habla inglés en voz alta.</h1>
          <p className="max-w-[40ch] text-body text-on-surface-variant">
            Elige una situación. El personaje responde en inglés y te corrige en español.
          </p>
          <p className="max-w-[40ch] text-[0.9375rem] text-on-surface-variant">
            Tu voz se envía a un servicio externo para transcribirla y no se guarda. Lo que dices o
            escribes llega a proveedores de IA gratuitos (Groq, Google, OpenRouter), que pueden
            usarlo para mejorar sus modelos. Las frases que envías y sus correcciones se guardan 7
            días para armar tu resumen, y puedes borrarlas desde el resumen. Si usas el dictado de
            respaldo del navegador, el audio puede ir al proveedor del navegador (p. ej. Google en
            Chrome). Demo gratuita con cuota diaria. No compartas datos personales.
          </p>
          {REPO_URL ? (
            <a
              href={REPO_URL}
              rel="noopener noreferrer"
              className="w-fit text-[0.9375rem] font-medium text-secondary underline underline-offset-4"
            >
              Ver código
            </a>
          ) : null}
        </section>
        <section className="md:col-span-7">
          <SetupForm />
        </section>
      </main>
    </>
  );
}

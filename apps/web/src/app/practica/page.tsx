import { redirect } from 'next/navigation';
import { PracticeGate } from '@/components/practice/practice-gate';
import { parseLevel, parseScenario } from '@/lib/scenarios';

export const metadata = { title: 'Charla en vivo · arIA' };

/** En Next 16 `searchParams` es una Promise. Parametros invalidos o ausentes vuelven a `/`. */
export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const scenario = parseScenario(params.escenario);
  const level = parseLevel(params.nivel);
  if (!scenario || !level) redirect('/');
  return <PracticeGate scenario={scenario} level={level} demoRequested={params.modo === 'demo'} />;
}

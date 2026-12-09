import type { HealthResponse } from '@speak/shared';

// Compile-time check that the shared contract resolves from the web app.
const contract: Pick<HealthResponse, 'status'> = { status: 'ok' };

export default function Home() {
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-semibold">Speak English</h1>
      <p className="mt-2">AI conversation tutor. Interface coming soon.</p>
      <p className="mt-4 text-sm">Shared contract: HealthResponse.status = {contract.status}</p>
    </main>
  );
}

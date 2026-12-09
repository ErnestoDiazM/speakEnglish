process.env.WEB_ORIGIN ??= 'http://localhost:3000';
// Defaults to the docker compose database (`npm run db:up`); CI provides its own.
process.env.DATABASE_URL ??= 'postgresql://speak:speak@localhost:5432/speak_english';
// Low limit so the throttling e2e test needs only a few requests (see app.e2e-spec.ts).
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '2';

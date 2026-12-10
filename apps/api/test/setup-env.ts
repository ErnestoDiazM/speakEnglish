process.env.WEB_ORIGIN ??= 'http://localhost:3000';
// Defaults to the docker compose database (`npm run db:up`); CI provides its own.
process.env.DATABASE_URL ??= 'postgresql://speak:speak@localhost:5432/speak_english';
// Low limit so the throttling e2e test needs only a few requests (see app.e2e-spec.ts).
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '2';
// The retention job must not delete rows behind the tests' back.
process.env.RETENTION_ENABLED = 'false';
// Generous defaults so the e2e files can open sessions freely; the limit tests lower them.
process.env.SESSIONS_PER_CLIENT_PER_DAY ??= '1000';
process.env.SESSIONS_PER_DAY ??= '1000000';
process.env.SESSION_RATE_LIMIT_PER_HOUR ??= '1000';
process.env.SUMMARIES_PER_DAY ??= '100000';

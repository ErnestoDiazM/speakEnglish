import { defineConfig } from 'prisma/config';

// The .env lives at the monorepo root; Prisma 7 no longer loads it by itself.
for (const path of ['.env', '../../.env']) {
  try {
    process.loadEnvFile(path);
  } catch {
    // Missing file: variables must come from the real environment (CI, Docker).
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});

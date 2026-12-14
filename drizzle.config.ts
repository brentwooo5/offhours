import { defineConfig } from 'drizzle-kit';

// `npm run db:generate` diffs db/schema.ts into SQL migrations under drizzle/.
// The app applies them itself (PGlite on first run, or DB_MIGRATE_ON_START=1); `npm run db:migrate` applies them to DATABASE_URL.
export default defineConfig({
  dialect: 'postgresql',
  schema: './db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? 'postgres://localhost/offhours' },
});

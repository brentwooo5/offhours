/** Apply drizzle/ migrations to DATABASE_URL. Runs in `vercel-build` before `next build`. */
import path from 'path';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.log('migrate: no DATABASE_URL — skipping (local dev uses embedded PGlite and migrates itself).');
  process.exit(0);
}
const client = postgres(url, { max: 1, prepare: false });
migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), 'drizzle') })
  .then(() => { console.log('migrate: up to date'); return client.end(); })
  .catch(async (e) => { console.error('migrate failed:', e); await client.end(); process.exit(1); });

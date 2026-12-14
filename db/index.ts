import path from 'path';
import type { SQL } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';
import { ensureSeeded } from './seed';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const migrationsFolder = path.join(process.cwd(), 'drizzle');

// One connection per server process, surviving dev hot reloads.
const g = globalThis as unknown as { __offhoursDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;

  if (url) {
    // Hosted Postgres (Neon, Supabase, RDS, docker-compose). prepare:false keeps it
    // compatible with transaction-mode poolers such as Neon's pooled endpoint.
    const { default: postgres } = await import('postgres');
    const { drizzle } = await import('drizzle-orm/postgres-js');
    const client = postgres(url, { prepare: false, max: Number(process.env.DB_POOL_MAX || 5) });
    const db = drizzle(client, { schema });
    if (process.env.DB_MIGRATE_ON_START === '1') {
      const { migrate } = await import('drizzle-orm/postgres-js/migrator');
      await migrate(db, { migrationsFolder });
    }
    await ensureSeeded(db as unknown as Db);
    return db as unknown as Db;
  }

  // No DATABASE_URL: embedded Postgres (PGlite) persisted to .pglite/ — zero setup for local dev.
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const client = new PGlite(process.env.PGLITE_DIR || path.join(process.cwd(), '.pglite'));
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  await ensureSeeded(db as unknown as Db);
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  if (!g.__offhoursDb) {
    g.__offhoursDb = connect().catch((e) => {
      g.__offhoursDb = undefined;
      throw e;
    });
  }
  return g.__offhoursDb;
}

/** Run raw SQL and return plain rows (postgres-js returns an array, PGlite returns { rows }). */
export async function rows<T>(db: Db, query: SQL): Promise<T[]> {
  const r = (await db.execute(query)) as unknown;
  return (Array.isArray(r) ? r : (r as { rows: T[] }).rows) as T[];
}

export { schema };

/** Wipe the database and let the app re-seed fresh demo data on its next request. */
import postgres from 'postgres';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.log('reset-demo: no DATABASE_URL. For local dev just delete the .pglite/ folder and restart.');
  process.exit(0);
}
const sql = postgres(url, { max: 1, prepare: false });
sql.begin(async (tx) => {
  await tx`TRUNCATE users, clubs, activities, registrations, transfers, user_clubs, club_budgets, budget_claims, blacklist, banners, app_meta RESTART IDENTITY CASCADE`;
}).then(() => { console.log('reset-demo: emptied — the next request re-seeds.'); return sql.end(); })
  .catch(async (e) => { console.error(e); await sql.end(); process.exit(1); });

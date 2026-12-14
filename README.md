# Offhours · 下班搭子

An after-work club platform for a company: colleagues find activities and sign up, club leaders run their clubs, admins see how it's all going. Chinese and English UI.

**Stack:** Next.js 16 (App Router) · React 19 · Postgres via Drizzle ORM · Auth.js v5 · Ant Design 6 · Recharts

## Run it locally

```bash
npm install
cp .env.example .env.local   # then set AUTH_SECRET: openssl rand -base64 32
npm run dev
```

Open http://localhost:3000 and pick a persona on **Sign in**. No database setup is needed: without `DATABASE_URL` the app starts an embedded Postgres ([PGlite](https://pglite.dev)) in `.pglite/`, applies the migrations and seeds demo data. Delete `.pglite/` to start fresh.

| Persona | Can |
|---|---|
| 张三 Zhang San · Member | Browse, sign up, cancel, hand a spot to a colleague, check in, see their attendance |
| 李社长 Leader Li · Club leader | Everything above, plus run After-School Board Games (放课后桌游社): create/edit/copy activities, sign-up lists, lottery draws, sign colleagues up, expense claims |
| 王管理 Admin Wang · Admin | Everything, for every club: dashboard, clubs, budgets, blacklist, announcements |

All demo people, clubs and emails are fictional (`@example.com`). The seed uses [Faker](https://fakerjs.dev) (fixed seed) for about 160 members and nine months of past activities, attendance and expense claims, so the dashboard has a real trend. All demo content is bilingual: names come with their pinyin, and clubs, activities, addresses, claims and the announcement carry English twins (`*_en` columns) that English readers see instead. Avatars are [DiceBear](https://www.dicebear.com) *Notionists Neutral* (CC0), rendered by `/api/avatar/[seed]`. Cover photos come from [Unsplash](https://unsplash.com/license); credits are in `public/covers/CREDITS.md`.

## What it does

- **Sign-up modes:** first come (confirmed in order when sign-up closes) or lottery (leader runs a draw). Optional sign-up window, intern / non-intern quotas, cancellation cut-off.
- **Spot transfer** to a colleague, if the activity allows it (leaders can override).
- **Check-in** by scanning the activity's QR code on arrival. Only the club's organisers and admins can see the code (it never appears in activity lists), check-in opens 2 hours before the start, and organisers can replace a code that leaked.
- **Two languages:** the whole UI, API errors and demo content in Chinese and English.
- **China time everywhere:** dates and times are shown and entered in China time (`lib/tz.ts`), whatever the server's or visitor's clock says.
- **No-show rule:** three no-shows in a row puts you on the blacklist until an admin lifts it.
- **Budgets:** annual budget per club, expense claims submitted by leaders and approved by admins.
- **Dashboard:** activities, sign-ups, attendance and spend by club, month and category.
- **Add to calendar** as a standard `.ics` file.

## How permissions work

Identity comes only from the Auth.js session (a signed JWT cookie). API routes ignore any user id sent by the browser.

- **Admin:** `users.role = 'admin'`, or listed in `ADMIN_EMAILS`.
- **Leader:** their email is in a club's leader emails; they can manage that club's activities, sign-up lists and claims, and nothing else.
- **Member:** everyone else who has signed in. People appear in the colleague picker (transfers, proxy sign-ups) after signing in once.

The rules live in `lib/session.ts` (`requireViewer`, `requireAdmin`, `requireActivityManager`, …) and `db/rules.ts`.

## Deploy (Vercel + Neon)

1. Create a Postgres database (e.g. Neon) and a Vercel project from this folder.
2. Set the env vars: `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct, for migrations), `AUTH_SECRET`, `NEXT_PUBLIC_BASE_URL`, and optionally `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN` (image uploads), `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET`.
3. Deploy. `vercel-build` runs the migrations before `next build`; the first request seeds the demo data (`SEED_DEMO=0` to skip).

For a **public demo**, also set `DEMO_MODE=1` and `CRON_SECRET`. Anyone can sign in as admin there, so:
- a nightly cron (`/api/internal/reset-demo`, 04:00 China time) wipes the data and re-seeds it around the current date, which also keeps "this week" from going stale;
- image uploads are turned off;
- the sign-in page tells visitors that changes don't last.

`vercel.json` schedules a daily job that settles sign-ups past their deadline (pages also settle them when an activity is opened) and the demo reset above, which does nothing unless `DEMO_MODE=1`.

### Docker

```bash
AUTH_SECRET=$(openssl rand -base64 32) docker compose up --build
```

Starts Postgres and the app; migrations run on start (`DB_MIGRATE_ON_START=1`).

## Scripts

| | |
|---|---|
| `npm run dev` | Dev server (embedded Postgres unless `DATABASE_URL` is set) |
| `npm run db:generate` | Diff `db/schema.ts` into a new SQL migration in `drizzle/` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:studio` | Browse the database with Drizzle Studio |
| `npm run db:reset-demo` | Empty a hosted database so it re-seeds |

## Layout

```
app/            pages and API routes (app/api/**/route.ts)
auth.ts         Auth.js config: demo personas, optional GitHub
db/schema.ts    tables
db/rules.ts     roles, auto-confirm, no-show blacklist
db/seed.ts      fictional, bilingual demo data (fixed seed)
db/index.ts     connection: Postgres if DATABASE_URL, else embedded PGlite
drizzle/        generated SQL migrations
lib/            session/permission helpers, i18n, formatting
```

## Licence

[MIT](LICENSE)

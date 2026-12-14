import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { auth } from '@/auth';
import { getDb, type Db } from '@/db';
import { users, activities } from '@/db/schema';
import { resolveRole, type Role } from '@/db/rules';
import { E, requestLang, type Msg } from '@/lib/errors';
import { localizeResponse } from '@/lib/localize';

export type Viewer = {
  id: number; name: string; name_en: string | null; email: string; image: string | null;
  role: Role; isAdmin: boolean; isLeader: boolean; managedClubIds: number[];
  managedClubs: { id: number; name: string; name_en: string | null }[];
};

/** The signed-in user, resolved from the Auth.js session — never from request parameters. */
export async function getViewer(db?: Db): Promise<Viewer | null> {
  const session = await auth();
  const uid = Number(session?.user?.id);
  if (!uid) return null;
  const d = db ?? (await getDb());
  const [u] = await d.select().from(users).where(eq(users.id, uid)).limit(1);
  // Guard against a stale cookie after a database reset: id and email must both match.
  if (!u || (session?.user?.email && u.email.toLowerCase() !== session.user.email.toLowerCase())) return null;
  const r = await resolveRole(d, u);
  return { id: u.id, name: u.name, name_en: u.name_en, email: u.email, image: u.image, ...r };
}

/** An error with a status and a bilingual message; `handle()` answers in the caller's language. */
export class HttpError extends Error {
  constructor(public status: number, public msg: Msg) { super(msg.en); }
}

export async function requireViewer(db?: Db) {
  const v = await getViewer(db);
  if (!v) throw new HttpError(401, E.signIn);
  return v;
}

export async function requireAdmin(db?: Db) {
  const v = await requireViewer(db);
  if (!v.isAdmin) throw new HttpError(403, E.adminsOnly);
  return v;
}

/** Admins manage everything; leaders manage their own clubs. */
export function canManageClub(v: Viewer, clubId: number | null | undefined) {
  return v.isAdmin || (clubId != null && v.managedClubIds.includes(Number(clubId)));
}

export async function requireClubManager(clubId: number | null | undefined, db?: Db) {
  const v = await requireViewer(db);
  if (!canManageClub(v, clubId)) throw new HttpError(403, E.notYourClub);
  return v;
}

/** For routes keyed by activity id: load the activity and check the viewer manages its club. */
export async function requireActivityManager(db: Db, activityId: number) {
  const v = await requireViewer(db);
  const [a] = await db.select().from(activities).where(eq(activities.id, activityId)).limit(1);
  if (!a) throw new HttpError(404, E.activityNotFound);
  if (!canManageClub(v, a.club_id)) throw new HttpError(403, E.notYourClub);
  return { viewer: v, activity: a };
}

/** Wrap a route handler: HttpError → JSON error with its status; anything else → 500 with a log line.
 * `error` is in the caller's language (lang cookie); `code` names the message for clients that want it. */
export function handle<Args extends unknown[]>(label: string, fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    const lang = requestLang(args[0]);
    try {
      const res = await fn(...args);
      // English readers get English content where it exists (see lib/localize.ts); editors pass ?raw=1.
      const raw = args[0] instanceof Request && new URL(args[0].url).searchParams.get('raw') === '1';
      return lang === 'en' && !raw ? await localizeResponse(res) : res;
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.msg[lang] }, { status: e.status });
      console.error(`${label} error:`, e);
      return NextResponse.json({ error: E.serverError[lang] }, { status: 500 });
    }
  };
}

export const num = (v: unknown) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new HttpError(400, E.badParam);
  return n;
};

/** Accept ISO strings / dates from request bodies; empty → null. */
export function toDate(v: unknown): Date | null {
  if (v == null || v === '') return null;
  const d = new Date(v as string);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, E.badTime(String(v)));
  return d;
}

/** Postgres unique_violation, whether raised by postgres-js or PGlite, wrapped by Drizzle or not. */
export function isUniqueViolation(e: unknown): boolean {
  for (let x = e as { code?: string; cause?: unknown } | undefined, i = 0; x && i < 4; x = x.cause as typeof x, i++) {
    if (x.code === '23505') return true;
  }
  return false;
}

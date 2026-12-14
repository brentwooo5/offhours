import { and, asc, desc, eq, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import type { Db } from './index';
import { activities, blacklist, clubs, registrations, users } from './schema';

export type Role = 'admin' | 'leader' | 'employee';

/** clubs.leader_emails is either "a@x, b@y" or '["a@x","b@y"]'. */
export function parseEmails(raw: string | null | undefined): string[] {
  const s = (raw || '').trim();
  if (!s) return [];
  if (s.startsWith('[')) {
    try { return (JSON.parse(s) as string[]).map((e) => e.trim().toLowerCase()).filter(Boolean); } catch { return []; }
  }
  return s.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

const envAdmins = () => (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

/** Admin: users.role = 'admin' or listed in ADMIN_EMAILS. Leader: named in an active club's leader_emails. */
export async function resolveRole(db: Db, user: { email: string; role: string }) {
  const email = user.email.toLowerCase();
  const isAdmin = user.role === 'admin' || envAdmins().includes(email);
  const active = await db.select({ id: clubs.id, name: clubs.name, name_en: clubs.name_en, leader_emails: clubs.leader_emails })
    .from(clubs).where(and(eq(clubs.status, 'active'), isNotNull(clubs.leader_emails)));
  const managedClubs = active.filter((c) => parseEmails(c.leader_emails).includes(email)).map(({ id, name, name_en }) => ({ id, name, name_en }));
  const isLeader = managedClubs.length > 0;
  const role: Role = isAdmin ? 'admin' : isLeader ? 'leader' : 'employee';
  return { role, isAdmin, isLeader, managedClubs, managedClubIds: managedClubs.map((c) => c.id) };
}
/** Live headcount: everyone holding a spot (pending, confirmed or checked in). */
/** Live headcount: pending + success registrations. */
export const liveCount = sql<number>`(SELECT count(*)::int FROM registrations r WHERE r.activity_id = ${activities.id} AND r.reg_status IN ('pending','success','attended'))`;

/**
 * Settle registrations for activities whose sign-up deadline has passed:
 * first `capacity` pending sign-ups (by time) succeed, the rest fail; capacity 0 = unlimited.
 */
export async function autoConfirmRegistrations(db: Db, activityId?: number) {
  const now = new Date();
  const due = await db.select({ id: activities.id, capacity: activities.capacity }).from(activities).where(and(
    isNotNull(activities.registration_deadline),
    lt(activities.registration_deadline, now),
    activityId ? eq(activities.id, activityId) : undefined,
  ));
  for (const act of due) {
    const pending = await db.select({ id: registrations.id }).from(registrations)
      .where(and(eq(registrations.activity_id, act.id), eq(registrations.reg_status, 'pending')))
      .orderBy(asc(registrations.created_at), asc(registrations.id));
    if (pending.length === 0) continue;
    const ids = pending.map((r) => r.id);
    const winners = act.capacity === 0 ? ids : ids.slice(0, act.capacity);
    const losers = act.capacity === 0 ? [] : ids.slice(act.capacity);
    if (winners.length) await db.update(registrations).set({ reg_status: 'success' }).where(inArray(registrations.id, winners));
    if (losers.length) await db.update(registrations).set({ reg_status: 'failed' }).where(inArray(registrations.id, losers));
  }
}

/** Three no-shows in a row (most recent attended/absent results) → auto blacklist. */
export async function autoCheckBlacklist(db: Db, userId: number) {
  const recent = await db.select({ s: registrations.reg_status }).from(registrations)
    .innerJoin(activities, eq(activities.id, registrations.activity_id))
    .where(and(eq(registrations.user_id, userId), inArray(registrations.reg_status, ['attended', 'absent'])))
    .orderBy(desc(activities.start_time)).limit(3);
  let consecutive = 0;
  for (const r of recent) { if (r.s === 'absent') consecutive++; else break; }
  if (consecutive >= 3) {
    await db.insert(blacklist).values({ user_id: userId, reason: 'auto' }).onConflictDoNothing();
  }
  const bl = await db.select({ id: blacklist.id }).from(blacklist).where(eq(blacklist.user_id, userId)).limit(1);
  return { consecutive_absences: consecutive, is_blacklisted: bl.length > 0 };
}

/** Look up a user by email (case-insensitive). People join by signing in once; there is no directory lookup. */
export async function findUserByEmail(db: Db, email: string) {
  const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`).limit(1);
  return u;
}

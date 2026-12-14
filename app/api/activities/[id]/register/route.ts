import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities, blacklist, registrations, users } from '@/db/schema';
import { handle, HttpError, isUniqueViolation, num, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const POST = handle('POST /api/activities/[id]/register', async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const id = num((await params).id);
  const viewer = await requireViewer(db); // the body's user_id is ignored: you can only sign yourself up
  const now = new Date();

  const [bl] = await db.select({ id: blacklist.id }).from(blacklist).where(eq(blacklist.user_id, viewer.id)).limit(1);
  if (bl) throw new HttpError(403, E.blacklisted);

  const [user] = await db.select().from(users).where(eq(users.id, viewer.id)).limit(1);
  if (user.banned_until && user.banned_until > now) {
    throw new HttpError(403, E.bannedUntil(user.banned_until.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'));
  }
  if (user.absent_count >= 3) {
    const until = new Date(now.getTime() + 30 * 24 * 3600_000);
    await db.update(users).set({ banned_until: until }).where(eq(users.id, viewer.id));
    throw new HttpError(403, E.tooManyAbsences);
  }

  const [activity] = await db.select().from(activities).where(eq(activities.id, id)).limit(1);
  if (!activity) throw new HttpError(404, E.activityNotFound);
  if (activity.status !== 'published') throw new HttpError(400, E.notPublished);
  if (activity.start_time <= now) throw new HttpError(400, E.alreadyStarted);
  if (activity.registration_start_time && activity.registration_start_time > now) throw new HttpError(400, E.notOpenYet);
  if (activity.registration_deadline && activity.registration_deadline < now) {
    throw new HttpError(400, activity.registration_mode === 'lottery' ? E.lotteryClosed : E.closed);
  }

  // Everyone starts as pending: confirmed in order at the deadline (first come) or by the draw (lottery).
  // A partial unique index guarantees one live sign-up per person even under double clicks.
  try {
    const [registration] = await db.insert(registrations)
      .values({ activity_id: id, user_id: viewer.id, user_name: viewer.name, reg_status: 'pending' })
      .returning();
    return NextResponse.json({ registration }, { status: 201 });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(400, E.alreadyRegistered);
    throw e;
  }
});

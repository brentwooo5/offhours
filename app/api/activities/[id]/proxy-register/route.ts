import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities, blacklist, registrations } from '@/db/schema';
import { findUserByEmail, liveCount } from '@/db/rules';
import { handle, HttpError, isUniqueViolation, num, requireActivityManager } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

/** A club manager signs a colleague up on their behalf. */
export const POST = handle('proxy-register', async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const id = num((await params).id);
  const { activity } = await requireActivityManager(db, id);
  const { target_email } = await request.json();
  if (!target_email) throw new HttpError(400, E.missingFields);
  if (activity.status !== 'published') throw new HttpError(400, E.notPublished);

  const target = await findUserByEmail(db, String(target_email));
  if (!target) throw new HttpError(404, E.userNotFound(String(target_email)));
  const [bl] = await db.select({ id: blacklist.id }).from(blacklist).where(eq(blacklist.user_id, target.id)).limit(1);
  if (bl) throw new HttpError(403, E.personBlacklisted(target.name));

  const lottery = activity.registration_mode === 'lottery';
  if (!lottery && activity.capacity > 0) {
    const [{ n }] = await db.select({ n: liveCount }).from(activities).where(eq(activities.id, id));
    if (n >= activity.capacity) throw new HttpError(400, E.full);
  }

  try {
    await db.insert(registrations).values({
      activity_id: id, user_id: target.id, user_name: target.name, reg_status: lottery ? 'pending' : 'success',
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(400, E.personAlreadyIn(target.name));
    throw e;
  }
  return NextResponse.json({ success: true, user_name: target.name, user_name_en: target.name_en, user_email: target.email });
});

import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities, clubs } from '@/db/schema';
import { autoConfirmRegistrations } from '@/db/rules';
import { canManageClub, getViewer, handle, HttpError, num, requireActivityManager, requireClubManager } from '@/lib/session';
import { E } from '@/lib/errors';
import { activityValues, listColumns } from '@/lib/activity';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle('GET /api/activities/[id]', async (_req: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  const id = num((await params).id);
  // Settle sign-ups lazily once the deadline has passed (no cron needed for the demo).
  await autoConfirmRegistrations(db, id);
  const [activity] = await db.select(listColumns).from(activities)
    .leftJoin(clubs, eq(clubs.id, activities.club_id))
    .where(eq(activities.id, id)).limit(1);
  if (!activity) throw new HttpError(404, E.activityNotFound);
  // Only the club's organisers (and admins) get the check-in code, for the QR they show on site.
  const viewer = await getViewer(db);
  if (viewer && canManageClub(viewer, activity.club_id)) {
    const [{ checkin_token }] = await db.select({ checkin_token: activities.checkin_token }).from(activities).where(eq(activities.id, id));
    return NextResponse.json({ activity: { ...activity, checkin_token } });
  }
  return NextResponse.json({ activity });
});

export const PUT = handle('PUT /api/activities/[id]', async (request: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  const id = num((await params).id);
  const { activity: existing } = await requireActivityManager(db, id);
  const values = activityValues(await request.json());
  // Moving an activity to another club requires managing that club too.
  if (values.club_id !== existing.club_id) await requireClubManager(values.club_id, db);
  const [activity] = await db.update(activities).set(values).where(eq(activities.id, id)).returning();
  return NextResponse.json({ activity });
});

export const DELETE = handle('DELETE /api/activities/[id]', async (_req: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  const id = num((await params).id);
  await requireActivityManager(db, id);
  await db.delete(activities).where(eq(activities.id, id)); // registrations cascade
  return NextResponse.json({ success: true });
});

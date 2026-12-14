import { NextRequest, NextResponse } from 'next/server';
import { and, eq, notInArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities, registrations } from '@/db/schema';
import { handle, HttpError, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ token: string }> };

async function findActivity(token: string) {
  const db = await getDb();
  const [a] = await db.select({ id: activities.id, title: activities.title, start_time: activities.start_time, end_time: activities.end_time, location: activities.location })
    .from(activities).where(eq(activities.checkin_token, token)).limit(1);
  if (!a) throw new HttpError(404, E.badCheckinLink);
  return { db, activity: a };
}

export const GET = handle('GET /api/checkin/[token]', async (_req: NextRequest, { params }: Ctx) => {
  const { activity } = await findActivity((await params).token);
  return NextResponse.json({ activity });
});

/** Check the signed-in user in (scanning the QR on site). */
export const POST = handle('POST /api/checkin/[token]', async (_req: NextRequest, { params }: Ctx) => {
  const { db, activity } = await findActivity((await params).token);
  const viewer = await requireViewer(db);
  // Only on site: from 2 hours before the start until 12 hours after the end.
  const now = Date.now(), H = 3600_000;
  if (now < activity.start_time.getTime() - 2 * H) throw new HttpError(400, E.checkinTooEarly);
  if (now > activity.end_time.getTime() + 12 * H) throw new HttpError(400, E.checkinClosed);

  const [reg] = await db.select({ id: registrations.id, reg_status: registrations.reg_status }).from(registrations)
    .where(and(eq(registrations.activity_id, activity.id), eq(registrations.user_id, viewer.id),
      notInArray(registrations.reg_status, ['cancelled', 'transferred', 'failed'])))
    .limit(1);
  if (!reg) throw new HttpError(403, E.notRegistered);
  if (reg.reg_status === 'attended') return NextResponse.json({ already: true });

  await db.update(registrations).set({ reg_status: 'attended' }).where(eq(registrations.id, reg.id));
  return NextResponse.json({ success: true });
});

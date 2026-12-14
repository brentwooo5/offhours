import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities, registrations } from '@/db/schema';
import { handle, HttpError, num, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const POST = handle('POST /api/activities/[id]/cancel', async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const id = num((await params).id);
  const viewer = await requireViewer(db);

  const [activity] = await db.select().from(activities).where(eq(activities.id, id)).limit(1);
  if (!activity) throw new HttpError(404, E.activityNotFound);

  const cutoff = new Date(activity.start_time.getTime() - activity.cancel_deadline_hours * 3600_000);
  if (new Date() > cutoff) {
    throw new HttpError(400, E.cancelTooLate(activity.cancel_deadline_hours));
  }

  const updated = await db.update(registrations).set({ reg_status: 'cancelled' })
    .where(and(eq(registrations.activity_id, id), eq(registrations.user_id, viewer.id),
      inArray(registrations.reg_status, ['pending', 'success'])))
    .returning({ id: registrations.id });
  if (updated.length === 0) throw new HttpError(404, E.registrationNotFound);
  return NextResponse.json({ success: true });
});

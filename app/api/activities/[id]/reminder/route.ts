import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities } from '@/db/schema';
import { handle, HttpError, num, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const POST = handle('reminder', async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const id = num((await params).id);
  const viewer = await requireViewer(db);
  const [a] = await db.select({ title: activities.title, opens: activities.registration_start_time })
    .from(activities).where(eq(activities.id, id)).limit(1);
  if (!a) throw new HttpError(404, E.activityNotFound);
  // TODO: deliver via email or chat once a notification channel is chosen. For now the intent is logged.
  console.log(`[Reminder] user=${viewer.id} activity=${id} ("${a.title}") opens=${a.opens?.toISOString() ?? '-'}`);
  return NextResponse.json({ success: true });
});

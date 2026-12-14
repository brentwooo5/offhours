import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities } from '@/db/schema';
import { handle, num, requireActivityManager } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Replace the check-in code (e.g. the QR was shared in a group chat). Old links stop working. */
export const POST = handle('POST /api/activities/[id]/checkin-token', async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const id = num((await params).id);
  await requireActivityManager(db, id);
  const checkin_token = crypto.randomBytes(16).toString('hex');
  await db.update(activities).set({ checkin_token }).where(eq(activities.id, id));
  return NextResponse.json({ checkin_token });
});

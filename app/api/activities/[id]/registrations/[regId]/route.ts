import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { registrations } from '@/db/schema';
import { autoCheckBlacklist } from '@/db/rules';
import { handle, HttpError, isUniqueViolation, num, requireActivityManager } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

const ALLOWED = ['pending', 'success', 'failed', 'attended', 'absent', 'cancelled', 'transferred'];

export const PATCH = handle('PATCH /api/activities/[id]/registrations/[regId]', async (request: NextRequest, { params }: { params: Promise<{ id: string; regId: string }> }) => {
  const db = await getDb();
  const p = await params;
  const id = num(p.id), regId = num(p.regId);
  await requireActivityManager(db, id);

  const { reg_status } = await request.json();
  if (!ALLOWED.includes(reg_status)) throw new HttpError(400, E.badStatus);

  try {
    const [updated] = await db.update(registrations).set({ reg_status })
      .where(and(eq(registrations.id, regId), eq(registrations.activity_id, id))).returning();
    if (!updated) throw new HttpError(404, E.registrationNotFound);
    if (reg_status === 'absent') await autoCheckBlacklist(db, updated.user_id);
    return NextResponse.json({ registration: updated });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(400, E.duplicateLive);
    throw e;
  }
});

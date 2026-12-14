import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { registrations } from '@/db/schema';
import { handle, HttpError, num, requireActivityManager } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const POST = handle('POST /api/activities/[id]/lottery', async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const id = num((await params).id);
  const { activity } = await requireActivityManager(db, id);
  if (activity.registration_mode !== 'lottery') throw new HttpError(400, E.notLottery);

  const result = await db.transaction(async (tx) => {
    const pending = await tx.select({ id: registrations.id }).from(registrations)
      .where(and(eq(registrations.activity_id, id), eq(registrations.reg_status, 'pending')))
      .for('update');
    if (pending.length === 0) throw new HttpError(400, E.nothingToDraw);

    // Fisher–Yates with a cryptographic RNG.
    const ids = pending.map((r) => r.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const cut = activity.capacity === 0 ? ids.length : Math.min(activity.capacity, ids.length);
    const won = ids.slice(0, cut), lost = ids.slice(cut);
    if (won.length) await tx.update(registrations).set({ reg_status: 'success' }).where(inArray(registrations.id, won));
    if (lost.length) await tx.update(registrations).set({ reg_status: 'failed' }).where(inArray(registrations.id, lost));
    return { total: ids.length, won: won.length, lost: lost.length };
  });

  return NextResponse.json({ success: true, ...result });
});

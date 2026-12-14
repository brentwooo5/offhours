import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities, blacklist, registrations, transfers } from '@/db/schema';
import { findUserByEmail } from '@/db/rules';
import { canManageClub, handle, HttpError, isUniqueViolation, num, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const POST = handle('POST /api/activities/[id]/transfer', async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const id = num((await params).id);
  const viewer = await requireViewer(db);
  const { from_user_id, to_email, bypass_transfer_check } = await request.json();
  if (!to_email) throw new HttpError(400, E.missingFields);

  const [activity] = await db.select().from(activities).where(eq(activities.id, id)).limit(1);
  if (!activity) throw new HttpError(404, E.activityNotFound);

  // Managers of the club may move anyone's spot and override "no transfers"; everyone else only their own.
  const manager = canManageClub(viewer, activity.club_id);
  const fromUserId = manager && from_user_id ? Number(from_user_id) : viewer.id;
  if (!activity.allow_transfer && !(manager && bypass_transfer_check)) throw new HttpError(400, E.transferNotAllowed);

  const toUser = await findUserByEmail(db, String(to_email));
  if (!toUser) throw new HttpError(404, E.userNotFound(String(to_email)));
  if (toUser.id === fromUserId) throw new HttpError(400, E.transferToSelf);
  if (toUser.banned_until && toUser.banned_until > new Date()) throw new HttpError(400, E.targetBanned);
  if (toUser.absent_count >= 3) throw new HttpError(400, E.targetAbsences);
  const [bl] = await db.select({ id: blacklist.id }).from(blacklist).where(eq(blacklist.user_id, toUser.id)).limit(1);
  if (bl) throw new HttpError(400, E.targetBlacklisted);

  const live = ['pending', 'success'];
  try {
    await db.transaction(async (tx) => {
      const [fromReg] = await tx.update(registrations).set({ reg_status: 'transferred' })
        .where(and(eq(registrations.activity_id, id), eq(registrations.user_id, fromUserId), inArray(registrations.reg_status, live)))
        .returning({ id: registrations.id });
      if (!fromReg) throw new HttpError(404, E.nothingToTransfer);
      const [newReg] = await tx.insert(registrations)
        .values({ activity_id: id, user_id: toUser.id, user_name: toUser.name, reg_status: 'success' })
        .returning({ id: registrations.id });
      await tx.insert(transfers).values({ registration_id: newReg.id, from_user_id: fromUserId, to_user_id: toUser.id });
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(400, E.targetAlreadyIn);
    throw e;
  }
  return NextResponse.json({ success: true, to_user_name: toUser.name, to_user_name_en: toUser.name_en });
});

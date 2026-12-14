import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, ne } from 'drizzle-orm';
import { getDb } from '@/db';
import { registrations, users } from '@/db/schema';
import { autoConfirmRegistrations } from '@/db/rules';
import { getViewer, handle, num, requireActivityManager } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const GET = handle('GET /api/activities/[id]/registrations', async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const id = num((await params).id);
  await autoConfirmRegistrations(db, id);

  // ?user_id=… means "my own registration" — always the signed-in user, whatever id is passed.
  // The full list (names + emails) is only for people who manage the activity's club.
  let onlyUser: number | undefined;
  if (request.nextUrl.searchParams.has('user_id')) {
    const viewer = await getViewer(db);
    if (!viewer) return NextResponse.json({ registrations: [] });
    onlyUser = viewer.id;
  } else {
    await requireActivityManager(db, id);
  }

  const list = await db.select({
    id: registrations.id, activity_id: registrations.activity_id, user_id: registrations.user_id,
    user_name: registrations.user_name, reg_status: registrations.reg_status, created_at: registrations.created_at,
    user_email: users.email, user_name_en: users.name_en,
  }).from(registrations)
    .leftJoin(users, eq(users.id, registrations.user_id))
    .where(and(eq(registrations.activity_id, id), ne(registrations.reg_status, 'cancelled'),
      onlyUser ? eq(registrations.user_id, onlyUser) : undefined))
    .orderBy(asc(registrations.created_at), asc(registrations.id));
  return NextResponse.json({ registrations: list });
});

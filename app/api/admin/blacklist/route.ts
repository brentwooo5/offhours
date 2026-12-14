import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { blacklist, users } from '@/db/schema';
import { findUserByEmail } from '@/db/rules';
import { handle, HttpError, requireAdmin } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const GET = handle('GET /api/admin/blacklist', async () => {
  const db = await getDb();
  await requireAdmin(db);
  const list = await db.select({
    id: blacklist.id, user_id: blacklist.user_id, reason: blacklist.reason, created_at: blacklist.created_at,
    name: users.name, name_en: users.name_en, email: users.email,
  }).from(blacklist).innerJoin(users, eq(users.id, blacklist.user_id)).orderBy(desc(blacklist.created_at));
  return NextResponse.json({ blacklist: list });
});

/** Body: { user_id } or { email }, plus optional reason. */
export const POST = handle('POST /api/admin/blacklist', async (request: NextRequest) => {
  const db = await getDb();
  await requireAdmin(db);
  const { user_id, email, reason } = await request.json();
  const user = email
    ? await findUserByEmail(db, String(email))
    : user_id ? (await db.select().from(users).where(eq(users.id, Number(user_id))).limit(1))[0] : undefined;
  if (!user) throw new HttpError(404, E.userNotFound(String(email ?? user_id)));
  await db.insert(blacklist).values({ user_id: user.id, reason: reason || 'manual' }).onConflictDoNothing();
  return NextResponse.json({ success: true });
});

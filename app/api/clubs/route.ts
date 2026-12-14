import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, getTableColumns, ne } from 'drizzle-orm';
import { getDb } from '@/db';
import { clubs, userClubs } from '@/db/schema';
import { getViewer, handle, HttpError, requireAdmin } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const GET = handle('GET /api/clubs', async (request: NextRequest) => {
  const db = await getDb();
  const sp = request.nextUrl.searchParams;
  const order = [asc(clubs.location), asc(clubs.category), asc(clubs.name)];

  // ?user_id=… adds the signed-in user's membership role (the id passed is not trusted).
  if (sp.has('user_id')) {
    const v = await getViewer(db);
    const list = await db.select({ ...getTableColumns(clubs), user_role: userClubs.role }).from(clubs)
      .leftJoin(userClubs, and(eq(userClubs.club_id, clubs.id), eq(userClubs.user_id, v?.id ?? -1)))
      .orderBy(...order);
    return NextResponse.json({ clubs: list });
  }

  const list = await db.select().from(clubs)
    .where(sp.get('include_disabled') === '1' ? undefined : ne(clubs.status, 'disabled'))
    .orderBy(...order);
  return NextResponse.json({ clubs: list });
});

export const POST = handle('POST /api/clubs', async (req: NextRequest) => {
  const db = await getDb();
  await requireAdmin(db);
  const b = await req.json();
  if (!b.name || !b.location) throw new HttpError(400, E.clubRequired);
  const [club] = await db.insert(clubs).values({
    name: b.name, name_en: b.name_en || null, location: b.location, category: b.category ?? '', description: b.description ?? '',
    description_en: b.description_en || null, leader_name_en: b.leader_name_en || null, co_leader_names_en: b.co_leader_names_en || null,
    leader_name: b.leader_name ?? '', co_leader_names: b.co_leader_names ?? '',
    leader_emails: b.leader_emails ?? '', co_leader_emails: b.co_leader_emails ?? null, status: 'active',
  }).returning();
  return NextResponse.json({ club }, { status: 201 });
});

import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, getTableColumns, inArray, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { budgetClaims, clubs } from '@/db/schema';
import { handle, HttpError, requireClubManager, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';
import { photosJson } from '@/lib/budget';

export const dynamic = 'force-dynamic';

export const GET = handle('GET /api/budget/claims', async (request: NextRequest) => {
  const db = await getDb();
  const v = await requireViewer(db);
  const sp = request.nextUrl.searchParams;
  const clubId = sp.get('club_id'), year = sp.get('year');

  const where: (SQL | undefined)[] = [];
  if (clubId) { await requireClubManager(Number(clubId), db); where.push(eq(budgetClaims.club_id, Number(clubId))); }
  else if (!v.isAdmin) {
    if (!v.isLeader) throw new HttpError(403, E.forbidden);
    where.push(inArray(budgetClaims.club_id, v.managedClubIds));
  }
  if (year) where.push(sql`EXTRACT(YEAR FROM ${budgetClaims.activity_date}) = ${Number(year)}`);

  const claims = await db.select({ ...getTableColumns(budgetClaims), club_name: clubs.name, club_name_en: clubs.name_en }).from(budgetClaims)
    .leftJoin(clubs, eq(clubs.id, budgetClaims.club_id)).where(and(...where)).orderBy(desc(budgetClaims.created_at));
  return NextResponse.json({ claims });
});

export const POST = handle('POST /api/budget/claims', async (req: NextRequest) => {
  const db = await getDb();
  const b = await req.json();
  if (!b.club_id || !b.activity_title || !b.activity_date || b.total_cost == null) {
    throw new HttpError(400, E.claimRequired);
  }
  const v = await requireClubManager(Number(b.club_id), db);
  const [claim] = await db.insert(budgetClaims).values({
    club_id: Number(b.club_id), activity_id: b.activity_id || null, activity_title: b.activity_title, activity_title_en: b.activity_title_en || null,
    activity_date: String(b.activity_date).slice(0, 10), oa_number: b.oa_number || null, total_cost: Number(b.total_cost),
    registered_count: Number(b.registered_count) || 0, actual_count: Number(b.actual_count) || 0,
    cost_detail: b.cost_detail || null, photos: photosJson(b.photos), status: 'pending', submitter_email: v.email,
  }).returning();
  return NextResponse.json({ claim }, { status: 201 });
});

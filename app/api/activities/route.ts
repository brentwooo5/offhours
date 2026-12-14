import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, desc, eq, inArray, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { activities, clubs } from '@/db/schema';
import { getViewer, handle, requireClubManager } from '@/lib/session';
import { activityValues, listColumns } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const GET = handle('GET /api/activities', async (request: NextRequest) => {
  const db = await getDb();
  const sp = request.nextUrl.searchParams;
  const category = sp.get('category');
  const location = sp.get('location');
  const asRole = sp.get('role'); // 'leader' | 'admin' asks for the management view
  const clubId = sp.get('club_id');

  const viewer = asRole && asRole !== 'employee' ? await getViewer(db) : null;
  const managing = !!viewer && (viewer.isAdmin || viewer.isLeader);

  const where: (SQL | undefined)[] = [];
  if (!managing) where.push(eq(activities.status, 'published'));
  if (category && category !== 'all') where.push(eq(activities.category, category));
  if (location && location !== 'all') where.push(eq(activities.location, location));

  if (clubId) {
    where.push(eq(activities.club_id, Number(clubId)));
    // Drafts of a club are only visible to its managers.
    if (managing && !viewer.isAdmin && !viewer.managedClubIds.includes(Number(clubId))) {
      where.push(eq(activities.status, 'published'));
    }
  } else if (managing && !(viewer.isAdmin && asRole === 'admin')) {
    if (viewer.managedClubIds.length === 0) return NextResponse.json({ activities: [] });
    where.push(inArray(activities.club_id, viewer.managedClubIds));
  }

  const list = await db.select(listColumns).from(activities)
    .leftJoin(clubs, eq(clubs.id, activities.club_id))
    .where(and(...where))
    .orderBy(desc(activities.created_at));
  return NextResponse.json({ activities: list });
});

export const POST = handle('POST /api/activities', async (request: NextRequest) => {
  const db = await getDb();
  const values = activityValues(await request.json());
  await requireClubManager(values.club_id, db);
  const [activity] = await db.insert(activities)
    .values({ ...values, checkin_token: crypto.randomBytes(16).toString('hex') })
    .returning();
  return NextResponse.json({ activity }, { status: 201 });
});

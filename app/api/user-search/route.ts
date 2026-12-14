import { NextRequest, NextResponse } from 'next/server';
import { ilike, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { handle, requireViewer } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** People picker for transfers, proxy sign-ups and the blacklist: searches everyone who has signed in. */
export const GET = handle('GET /api/user-search', async (request: NextRequest) => {
  const db = await getDb();
  await requireViewer(db);
  const q = (request.nextUrl.searchParams.get('name') || request.nextUrl.searchParams.get('q') || '').trim();
  if (!q) return NextResponse.json({ users: [] });

  const like = `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
  const found = await db.select({ id: users.id, name: users.name, name_en: users.name_en, email: users.email, image: users.image })
    .from(users).where(or(ilike(users.name, like), ilike(users.name_en, like), ilike(users.email, like))).limit(20);

  // Same response shape the pickers already consume.
  return NextResponse.json({
    total: found.length,
    users: found.map((u) => ({
      id: String(u.id), name: u.name, name_en: u.name_en, redName: u.name, email: u.email,
      department: '', departmentPath: '', avatarUrl: u.image ?? '', workingPlace: '', isIntern: false, leader: '',
    })),
  });
});

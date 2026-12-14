import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { blacklist } from '@/db/schema';
import { handle, num, requireAdmin } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const DELETE = handle('DELETE /api/admin/blacklist/[userId]', async (_req: NextRequest, { params }: { params: Promise<{ userId: string }> }) => {
  const db = await getDb();
  await requireAdmin(db);
  await db.delete(blacklist).where(eq(blacklist.user_id, num((await params).userId)));
  return NextResponse.json({ success: true });
});

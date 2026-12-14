import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { banners } from '@/db/schema';
import { handle, HttpError, num, requireAdmin } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle('PATCH /api/banners/[id]', async (request: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  await requireAdmin(db);
  const id = num((await params).id);
  const body = await request.json();
  const set = Object.fromEntries((['title', 'title_en', 'image_url', 'image_url_en', 'link_url', 'sort_order', 'enabled'] as const)
    .filter((k) => body[k] !== undefined).map((k) => [k, body[k]]));
  if (Object.keys(set).length === 0) throw new HttpError(400, E.nothingToUpdate);
  const [banner] = await db.update(banners).set(set).where(eq(banners.id, id)).returning();
  if (!banner) throw new HttpError(404, E.notFound);
  return NextResponse.json({ banner });
});

export const DELETE = handle('DELETE /api/banners/[id]', async (_req: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  await requireAdmin(db);
  await db.delete(banners).where(eq(banners.id, num((await params).id)));
  return NextResponse.json({ ok: true });
});

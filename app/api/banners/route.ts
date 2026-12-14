import { NextRequest, NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { banners } from '@/db/schema';
import { handle, HttpError, requireAdmin } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const GET = handle('GET /api/banners', async () => {
  const db = await getDb();
  return NextResponse.json({ banners: await db.select().from(banners).orderBy(asc(banners.sort_order), asc(banners.id)) });
});

export const POST = handle('POST /api/banners', async (request: NextRequest) => {
  const db = await getDb();
  await requireAdmin(db);
  const { title, title_en, image_url, image_url_en, link_url, sort_order, enabled } = await request.json();
  if (!image_url) throw new HttpError(400, E.imageRequired);
  const [banner] = await db.insert(banners).values({
    title: title || null, title_en: title_en || null, image_url, image_url_en: image_url_en || null, link_url: link_url || null, sort_order: sort_order ?? 0, enabled: enabled ?? 1,
  }).returning();
  return NextResponse.json({ banner }, { status: 201 });
});

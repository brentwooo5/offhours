import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { clubs } from '@/db/schema';
import { handle, HttpError, num, requireAdmin } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle('GET /api/clubs/[id]', async (_req: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  const [club] = await db.select().from(clubs).where(eq(clubs.id, num((await params).id))).limit(1);
  if (!club) throw new HttpError(404, E.notFound);
  return NextResponse.json({ club });
});

const EDITABLE = ['name', 'name_en', 'location', 'category', 'description', 'description_en', 'leader_name', 'leader_name_en',
  'co_leader_names', 'co_leader_names_en', 'leader_emails', 'co_leader_emails', 'status'] as const;

export const PATCH = handle('PATCH /api/clubs/[id]', async (req: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  await requireAdmin(db);
  const id = num((await params).id);
  const body = await req.json();
  // Only fields present (and non-null) in the body change — same as the old COALESCE update.
  const set = Object.fromEntries(EDITABLE.filter((k) => body[k] != null).map((k) => [k, body[k]]));
  if (Object.keys(set).length === 0) throw new HttpError(400, E.nothingToUpdate);
  const [club] = await db.update(clubs).set(set).where(eq(clubs.id, id)).returning();
  if (!club) throw new HttpError(404, E.notFound);
  return NextResponse.json({ club });
});

export const DELETE = handle('DELETE /api/clubs/[id]', async (_req: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  await requireAdmin(db);
  await db.update(clubs).set({ status: 'disabled' }).where(eq(clubs.id, num((await params).id)));
  return NextResponse.json({ ok: true });
});

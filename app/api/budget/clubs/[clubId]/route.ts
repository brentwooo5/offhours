import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { clubBudgets, clubs } from '@/db/schema';
import { handle, HttpError, num, requireAdmin, requireClubManager } from '@/lib/session';
import { E } from '@/lib/errors';
import { chinaYear } from '@/lib/tz';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ clubId: string }> };

export const GET = handle('GET /api/budget/clubs/[clubId]', async (req: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  const clubId = num((await params).clubId);
  await requireClubManager(clubId, db);
  const year = Number(req.nextUrl.searchParams.get('year')) || chinaYear();
  const [budget] = await db.select().from(clubBudgets).where(and(eq(clubBudgets.club_id, clubId), eq(clubBudgets.year, year))).limit(1);
  return NextResponse.json({ budget: budget ?? null });
});

export const PATCH = handle('PATCH /api/budget/clubs/[clubId]', async (req: NextRequest, { params }: Ctx) => {
  const db = await getDb();
  await requireAdmin(db);
  const clubId = num((await params).clubId);
  const { annual_budget, year } = await req.json();
  if (annual_budget == null || Number(annual_budget) < 0) throw new HttpError(400, E.badBudget);
  const [club] = await db.select({ id: clubs.id }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
  if (!club) throw new HttpError(404, E.clubNotFound);
  const [budget] = await db.insert(clubBudgets)
    .values({ club_id: clubId, annual_budget: Number(annual_budget), year: Number(year) || chinaYear() })
    .onConflictDoUpdate({ target: [clubBudgets.club_id, clubBudgets.year], set: { annual_budget: Number(annual_budget), updated_at: sql`now()` } })
    .returning();
  return NextResponse.json({ budget });
});

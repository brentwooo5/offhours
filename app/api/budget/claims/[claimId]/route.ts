import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { budgetClaims } from '@/db/schema';
import { handle, HttpError, num, requireClubManager } from '@/lib/session';
import { E } from '@/lib/errors';
import { photosJson } from '@/lib/budget';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ claimId: string }> };

const FIELDS = ['activity_id', 'activity_title', 'activity_title_en', 'activity_date', 'oa_number', 'total_cost', 'registered_count', 'actual_count', 'cost_detail', 'photos', 'status'] as const;

async function load(claimId: number) {
  const db = await getDb();
  const [claim] = await db.select().from(budgetClaims).where(eq(budgetClaims.id, claimId)).limit(1);
  if (!claim) throw new HttpError(404, E.claimNotFound);
  const viewer = await requireClubManager(claim.club_id, db);
  return { db, claim, viewer };
}

/** Leaders edit their own club's pending claims; only admins approve/reject (change status) or edit after review. */
/** One claim, for the edit form (ask with ?raw=1 to get the stored text). */
export const GET = handle('GET /api/budget/claims/[claimId]', async (_req: NextRequest, { params }: Ctx) => {
  const { claim } = await load(num((await params).claimId));
  return NextResponse.json({ claim });
});

export const PATCH = handle('PATCH /api/budget/claims/[claimId]', async (req: NextRequest, { params }: Ctx) => {
  const claimId = num((await params).claimId);
  const { db, claim, viewer } = await load(claimId);
  const body = await req.json();
  if (!viewer.isAdmin && (body.status !== undefined || claim.status !== 'pending')) {
    throw new HttpError(403, E.claimReviewAdmin);
  }
  const set: Record<string, unknown> = {};
  for (const f of FIELDS) {
    if (body[f] === undefined) continue;
    set[f] = f === 'photos' ? photosJson(body[f]) : f === 'activity_date' ? String(body[f]).slice(0, 10) : body[f];
  }
  if (Object.keys(set).length === 0) throw new HttpError(400, E.nothingToUpdate);
  const [updated] = await db.update(budgetClaims).set({ ...set, updated_at: sql`now()` }).where(eq(budgetClaims.id, claimId)).returning();
  return NextResponse.json({ claim: updated });
});

export const DELETE = handle('DELETE /api/budget/claims/[claimId]', async (_req: NextRequest, { params }: Ctx) => {
  const claimId = num((await params).claimId);
  const { db, claim } = await load(claimId);
  if (claim.status !== 'pending') throw new HttpError(400, E.claimDeletePending);
  await db.delete(budgetClaims).where(eq(budgetClaims.id, claimId));
  return NextResponse.json({ ok: true });
});

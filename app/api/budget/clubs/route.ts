import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb, rows } from '@/db';
import { handle, HttpError, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';
import { chinaYear } from '@/lib/tz';

export const dynamic = 'force-dynamic';

/** Budget overview per club for a year. Admins see every club; leaders see the clubs they run. */
export const GET = handle('GET /api/budget/clubs', async (request: NextRequest) => {
  const db = await getDb();
  const v = await requireViewer(db);
  if (!v.isAdmin && !v.isLeader) throw new HttpError(403, E.forbidden);
  const year = Number(request.nextUrl.searchParams.get('year')) || chinaYear();
  const scope = v.isAdmin ? sql`` : sql`AND c.id IN (${sql.join(v.managedClubIds.map((id) => sql`${id}`), sql`, `)})`;

  const list = await rows(db, sql`
    SELECT c.id, c.name, c.name_en, c.category,
      COALESCE(cb.annual_budget, 0) AS annual_budget,
      COALESCE(used.total, 0) AS used,
      COALESCE(cb.annual_budget, 0) - COALESCE(used.total, 0) AS remaining,
      COALESCE(pending.cnt, 0)::int AS pending_count
    FROM clubs c
    LEFT JOIN club_budgets cb ON cb.club_id = c.id AND cb.year = ${year}
    LEFT JOIN (SELECT club_id, SUM(total_cost) AS total FROM budget_claims
               WHERE status = 'approved' AND EXTRACT(YEAR FROM activity_date) = ${year} GROUP BY club_id) used ON used.club_id = c.id
    LEFT JOIN (SELECT club_id, COUNT(*) AS cnt FROM budget_claims
               WHERE status = 'pending' AND EXTRACT(YEAR FROM activity_date) = ${year} GROUP BY club_id) pending ON pending.club_id = c.id
    WHERE c.status <> 'disabled' ${scope}
    ORDER BY c.name`);
  return NextResponse.json({ clubs: list });
});

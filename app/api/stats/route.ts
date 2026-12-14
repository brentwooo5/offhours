import { NextRequest, NextResponse } from 'next/server';
import { sql, type SQL } from 'drizzle-orm';
import { getDb, rows } from '@/db';
import { handle, HttpError, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';
import { APP_TZ, chinaYear } from '@/lib/tz';

export const dynamic = 'force-dynamic';

const TZ = APP_TZ; // month/day grouping in China time, like the rest of the app (lib/tz.ts)
const ACTIVE = sql`('pending','success','attended','absent')`;

/** Dashboard numbers. Admins see everything; leaders may ask for one club they run (?club_id=). */
export const GET = handle('GET /api/stats', async (request: NextRequest) => {
  const db = await getDb();
  const v = await requireViewer(db);
  const sp = request.nextUrl.searchParams;
  const clubId = sp.get('club_id') ? Number(sp.get('club_id')) : null;
  if (!v.isAdmin && !(clubId && v.managedClubIds.includes(clubId))) throw new HttpError(403, E.forbidden);

  const year = sp.get('year'), month = sp.get('month'), startDate = sp.get('start_date'), endDate = sp.get('end_date');
  const local = sql`(a.start_time AT TIME ZONE ${TZ}::text)`;

  // Time window on activity start, in the app's timezone.
  const time: SQL[] = [];
  if (startDate || endDate) {
    if (startDate) time.push(sql`${local}::date >= ${startDate}::date`);
    if (endDate) time.push(sql`${local}::date <= ${endDate}::date`);
  } else if (year && month) {
    time.push(sql`to_char(${local}, 'YYYY-MM') = ${`${year}-${month.padStart(2, '0')}`}`);
  } else if (year) {
    time.push(sql`to_char(${local}, 'YYYY') = ${year}`);
  }
  const club = clubId ? [sql`a.club_id = ${clubId}`] : [];
  const all = [...club, ...time];
  const where = (extra: SQL[] = []) => {
    const parts = [...all, ...extra];
    return parts.length ? sql`WHERE ${sql.join(parts, sql` AND `)}` : sql``;
  };

  const [totals] = await rows<{
    total_activities: number; total_registrations: number; unique_participants: number; attended: number; absent: number;
  }>(db, sql`
    SELECT
      (SELECT count(*)::int FROM activities a ${where()}) AS total_activities,
      count(*) FILTER (WHERE r.reg_status IN ${ACTIVE})::int AS total_registrations,
      count(DISTINCT r.user_id) FILTER (WHERE r.reg_status IN ${ACTIVE})::int AS unique_participants,
      count(*) FILTER (WHERE r.reg_status = 'attended')::int AS attended,
      count(*) FILTER (WHERE r.reg_status = 'absent')::int AS absent
    FROM registrations r JOIN activities a ON a.id = r.activity_id ${where()}`);

  // Approved spend in the same window, dated by the activity the claim is for.
  const claimTime: SQL[] = [];
  if (startDate || endDate) {
    if (startDate) claimTime.push(sql`activity_date >= ${startDate}::date`);
    if (endDate) claimTime.push(sql`activity_date <= ${endDate}::date`);
  } else if (year && month) {
    claimTime.push(sql`to_char(activity_date, 'YYYY-MM') = ${`${year}-${month.padStart(2, '0')}`}`);
  } else if (year) {
    claimTime.push(sql`to_char(activity_date, 'YYYY') = ${year}`);
  }
  const claimWhere = [sql`status = 'approved'`, ...(clubId ? [sql`club_id = ${clubId}`] : []), ...claimTime];
  const [{ used }] = await rows<{ used: number }>(db, sql`
    SELECT COALESCE(SUM(total_cost), 0)::float8 AS used FROM budget_claims WHERE ${sql.join(claimWhere, sql` AND `)}`);

  const budgetYear = Number(year) || chinaYear();
  const clubStats = await rows<{
    club_id: number; club_name: string; category: string; activity_count: number; registration_count: number;
    attended_count: number; absent_count: number; annual_budget: number; budget_used: number; unique_participants: number;
  }>(db, sql`
    SELECT c.id AS club_id, c.name AS club_name, c.name_en AS club_name_en, c.category,
      count(DISTINCT a.id)::int AS activity_count,
      count(DISTINCT r.id) FILTER (WHERE r.reg_status IN ${ACTIVE})::int AS registration_count,
      count(DISTINCT r.id) FILTER (WHERE r.reg_status = 'attended')::int AS attended_count,
      count(DISTINCT r.id) FILTER (WHERE r.reg_status = 'absent')::int AS absent_count,
      COALESCE(MAX(cb.annual_budget), 0)::float8 AS annual_budget,
      COALESCE(MAX(bcu.budget_used), 0)::float8 AS budget_used,
      count(DISTINCT r.user_id) FILTER (WHERE r.reg_status IN ${ACTIVE})::int AS unique_participants
    FROM clubs c
    LEFT JOIN activities a ON a.club_id = c.id ${time.length ? sql`AND ${sql.join(time, sql` AND `)}` : sql``}
    LEFT JOIN registrations r ON r.activity_id = a.id
    LEFT JOIN club_budgets cb ON cb.club_id = c.id AND cb.year = ${budgetYear}
    LEFT JOIN (SELECT club_id, SUM(total_cost) AS budget_used FROM budget_claims
      WHERE status = 'approved' AND EXTRACT(YEAR FROM activity_date) = ${budgetYear} GROUP BY club_id) bcu
      ON bcu.club_id = c.id
    WHERE c.status = 'active' ${clubId ? sql`AND c.id = ${clubId}` : sql``}
    GROUP BY c.id ORDER BY c.id`);

  // Last 12 months with activity — follows the club filter, not the time filter.
  const monthlyTrend = (await rows<{ month: string; activity_count: number; registration_count: number }>(db, sql`
    SELECT to_char(${local}, 'YYYY-MM') AS month,
      count(DISTINCT a.id)::int AS activity_count,
      count(DISTINCT r.id) FILTER (WHERE r.reg_status IN ${ACTIVE})::int AS registration_count
    FROM activities a LEFT JOIN registrations r ON r.activity_id = a.id
    ${club.length ? sql`WHERE ${club[0]}` : sql``}
    GROUP BY 1 ORDER BY 1 DESC LIMIT 12`)).reverse();

  const categoryStats = await rows<{ category: string; activity_count: number; registration_count: number }>(db, sql`
    SELECT a.category,
      count(DISTINCT a.id)::int AS activity_count,
      count(DISTINCT r.id) FILTER (WHERE r.reg_status IN ${ACTIVE})::int AS registration_count
    FROM activities a LEFT JOIN registrations r ON r.activity_id = a.id
    ${where()} GROUP BY a.category`);

  const rate = (att: number, abs: number) => (att + abs > 0 ? att / (att + abs) : null);
  return NextResponse.json({
    totalActivities: totals.total_activities,
    totalRegistrations: totals.total_registrations,
    uniqueParticipants: totals.unique_participants,
    totalAttended: totals.attended,
    avgAttendanceRate: rate(totals.attended, totals.absent) ?? 0,
    totalBudgetUsed: used,
    clubStats: clubStats.map((cs) => ({
      ...cs,
      attendance_rate: rate(cs.attended_count, cs.absent_count),
      budget_ratio: cs.annual_budget > 0 ? cs.budget_used / cs.annual_budget : null,
    })),
    monthlyTrend,
    categoryStats,
  });
});

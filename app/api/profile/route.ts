import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb, rows } from '@/db';
import { autoCheckBlacklist } from '@/db/rules';
import { handle, requireViewer } from '@/lib/session';

export const dynamic = 'force-dynamic';

type Reg = {
  id: number; reg_status: string; created_at: Date; activity_id: number; title: string; category: string;
  location: string; start_time: Date; end_time: Date; activity_status: string; organizer_name: string; registration_mode: string;
  title_en: string | null; organizer_name_en: string | null;
};

/** The signed-in user's profile: their latest registration per activity, stats, and no-show standing. */
export const GET = handle('GET /api/profile', async () => {
  const db = await getDb();
  const v = await requireViewer(db);

  const registrations = await rows<Reg>(db, sql`
    SELECT * FROM (
      SELECT DISTINCT ON (r.activity_id)
        r.id, r.reg_status, r.created_at, a.id AS activity_id, a.title, a.category, a.location,
        a.start_time, a.end_time, a.status AS activity_status, a.organizer_name, a.registration_mode,
        a.title_en, a.organizer_name_en
      FROM registrations r JOIN activities a ON a.id = r.activity_id
      WHERE r.user_id = ${v.id}
      ORDER BY r.activity_id, r.id DESC
    ) latest ORDER BY created_at DESC`);

  const now = Date.now();
  const ended = (r: Reg) => new Date(r.end_time).getTime() <= now;
  const stats = {
    total: registrations.length,
    active: registrations.filter((r) => ['success', 'pending'].includes(r.reg_status) && !ended(r)).length,
    attended: registrations.filter((r) => r.reg_status === 'attended' || (r.reg_status === 'success' && ended(r))).length,
    absent: registrations.filter((r) => r.reg_status === 'absent').length,
    cancelled: registrations.filter((r) => r.reg_status === 'cancelled').length,
  };

  const { consecutive_absences, is_blacklisted } = await autoCheckBlacklist(db, v.id);
  const user = { id: v.id, name: v.name, name_en: v.name_en, email: v.email, image: v.image, role: v.role };
  return NextResponse.json({ user, registrations, stats, consecutive_absences, is_blacklisted });
});

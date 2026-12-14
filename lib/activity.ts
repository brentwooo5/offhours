import { getTableColumns } from 'drizzle-orm';
import { activities, clubs } from '@/db/schema';
import { liveCount } from '@/db/rules';
import { HttpError, toDate } from '@/lib/session';
import { E } from '@/lib/errors';

// The check-in code is the only thing standing between "on site" and "at home": it never goes out in a list.
const publicColumns = Object.fromEntries(Object.entries(getTableColumns(activities)).filter(([k]) => k !== 'checkin_token')) as
  Omit<ReturnType<typeof getTableColumns<typeof activities>>, 'checkin_token'>;

/** Activity row + club name + live headcount, the shape every activity endpoint returns (minus the check-in code). */
export const listColumns = { ...publicColumns, club_name: clubs.name, club_name_en: clubs.name_en, registered_count: liveCount };

const opt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Shared by POST and PUT: turn a request body into column values. */
export function activityValues(b: Record<string, unknown>) {
  const start = toDate(b.start_time), end = toDate(b.end_time);
  if (!b.title || !b.category || !b.location || !start || !end) throw new HttpError(400, E.missingFields);
  if (end <= start) throw new HttpError(400, E.endBeforeStart);
  return {
    title: String(b.title),
    title_en: opt(b.title_en),
    category: String(b.category),
    location: String(b.location),
    address: (b.address as string) || null,
    address_en: opt(b.address_en),
    start_time: start,
    end_time: end,
    capacity: b.capacity == null || b.capacity === '' ? 50 : Number(b.capacity),
    description: (b.description as string) ?? '',
    description_en: opt(b.description_en),
    organizer_name: (b.organizer_name as string) || '—',
    organizer_name_en: opt(b.organizer_name_en),
    status: (b.status as string) || 'draft',
    cancel_deadline_hours: b.cancel_deadline_hours == null ? 24 : Number(b.cancel_deadline_hours),
    allow_transfer: b.allow_transfer ? 1 : 0,
    registration_mode: (b.registration_mode as string) || 'first_come',
    club_id: b.club_id ? Number(b.club_id) : null,
    intern_quota: Number(b.intern_quota ?? 0),
    non_intern_quota: Number(b.non_intern_quota ?? 0),
    registration_start_time: toDate(b.registration_start_time),
    registration_deadline: toDate(b.registration_deadline),
    cover_image: (b.cover_image as string) || null,
  };
}


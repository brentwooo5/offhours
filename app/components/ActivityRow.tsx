'use client';

import Link from 'next/link';
import { getDisplayStatus } from '@/lib/activity-status';
import { useI18n, type DictKey } from '@/lib/i18n';
import { modeKey, shortDate, timeRange } from '@/lib/format';

export interface ActivityListItem {
  id: number;
  title: string;
  category: string;
  location: string;
  start_time: string;
  end_time: string;
  capacity: number;
  registered_count: number;
  status: string;
  registration_mode: string;
  club_id?: number | null;
  club_name?: string | null;
  intern_quota?: number | null;
  non_intern_quota?: number | null;
  registration_start_time?: string | null;
  registration_deadline?: string | null;
  cover_image?: string | null;
}

/** What the row's button says, and how loud it is. All of them open the activity page. */
export function rowAction(a: ActivityListItem, mine: boolean, lang: 'zh' | 'en'): { key: DictKey; vars?: Record<string, string>; tone: 'primary' | 'outline' | 'muted' } {
  const s = getDisplayStatus(a).key;
  if (s === 'ended') return { key: 'actEnded', tone: 'muted' };
  if (s === 'ongoing') return { key: 'actOngoing', tone: 'muted' };
  if (mine) return { key: 'actYoureIn', tone: 'outline' };
  if (s === 'preparing') {
    return a.registration_start_time
      ? { key: 'actOpens', vars: { date: shortDate(new Date(a.registration_start_time), lang) }, tone: 'outline' }
      : { key: 'stPreparing', tone: 'outline' };
  }
  if (s === 'pending_start') return { key: 'actClosed', tone: 'muted' };
  const full = a.capacity > 0 && a.registration_mode !== 'lottery' && a.registered_count >= a.capacity;
  if (full) return { key: 'actFull', tone: 'muted' };
  return { key: a.registration_mode === 'lottery' ? 'actEnterDraw' : 'actSignUp', tone: 'primary' };
}

export default function ActivityRow({ a, mine, showClub = true }: { a: ActivityListItem; mine: boolean; showClub?: boolean }) {
  const { t, lang, city } = useI18n();
  const action = rowAction(a, mine, lang);
  const unlimited = a.capacity === 0;
  const pct = unlimited ? 0 : Math.min(100, (a.registered_count / a.capacity) * 100);
  const full = !unlimited && a.registered_count >= a.capacity;
  const right = unlimited ? t('unlimited')
    : full ? t('full')
    : (a.intern_quota ?? 0) > 0 ? t('internsN', { n: a.intern_quota ?? 0 })
    : t('spotsLeft', { n: a.capacity - a.registered_count });
  const ended = getDisplayStatus(a).key === 'ended';
  const href = `/activity/${a.id}`;

  return (
    <div className={`arow${ended ? ' arow-ended' : ''}`}>
      <div className="arow-time num muted">{timeRange(a.start_time, a.end_time, lang)}</div>
      <div className="arow-main">
        <Link href={href} className="arow-title">{a.title}</Link>
        <div className="arow-meta muted">
          {showClub && a.club_name ? (
            <>
              {a.club_id ? <Link href={`/clubs/${a.club_id}`} className="link-underline" style={{ color: '#111111' }}>{a.club_name}</Link> : a.club_name}
              {' · '}
            </>
          ) : null}
          {city(a.location)} · {t(modeKey(a))}
        </div>
      </div>
      <div className="arow-thumb">
        {a.cover_image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.cover_image} alt="" loading="lazy" />
        ) : null}
      </div>
      <div className="arow-action">
        <div>
          <div className="num" style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <span>{a.registered_count}{unlimited ? '' : ` / ${a.capacity}`}</span>
            <span className="muted">{right}</span>
          </div>
          <div className="bar" style={{ marginTop: 5 }}><span style={{ width: `${pct}%` }} /></div>
        </div>
        <Link href={href} className={`btn btn-block${action.tone === 'primary' ? ' btn-primary' : action.tone === 'muted' ? ' btn-muted' : ''}`}>
          {t(action.key, action.vars)}
        </Link>
      </div>
    </div>
  );
}

export const ACTIVITY_ROW_CSS = `
  .arow { display: grid; grid-template-columns: 96px minmax(0, 1fr) 76px 140px; gap: 16px; align-items: center; padding: 16px 0; border-top: 1px solid var(--rule-soft); }
  .arow:first-child { border-top: 0; }
  .arow-time { font-size: 14px; align-self: start; padding-top: 2px; }
  .arow-main { min-width: 0; align-self: start; }
  .arow-title { font-size: 17px; font-weight: 600; text-decoration: none; color: var(--ink); line-height: 1.35; }
  .arow-title:hover { color: var(--accent); }
  .arow-meta { font-size: 13px; margin-top: 4px; line-height: 1.5; }
  .arow-thumb { width: 76px; height: 76px; }
  .arow-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; background: var(--track); }
  .arow-action { display: flex; flex-direction: column; gap: 8px; }
  .arow-ended .arow-title, .arow-ended .arow-thumb { opacity: 0.55; }
  @media (max-width: 640px) {
    .arow { grid-template-columns: minmax(0, 1fr) 64px; grid-template-areas: "time thumb" "main thumb" "action action"; gap: 6px 12px; }
    .arow-time { grid-area: time; padding: 0; }
    .arow-main { grid-area: main; }
    .arow-thumb { grid-area: thumb; width: 64px; height: 64px; align-self: start; }
    .arow-action { grid-area: action; flex-direction: row; align-items: center; gap: 12px; margin-top: 8px; }
    .arow-action > div:first-child { flex: 1; }
    .arow-action .btn { width: auto; min-width: 120px; }
  }
`;

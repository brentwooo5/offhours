'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Skeleton } from 'antd';
import { getDisplayStatus } from '@/lib/activity-status';
import { useI18n } from '@/lib/i18n';
import { dayKey, dayOfMonth, monthShort, shortDate, weekday, dateTime } from '@/lib/format';
import { fromWall, wall } from '@/lib/tz';
import { isActiveReg, useMe } from '@/lib/useMe';
import ActivityRow, { ACTIVITY_ROW_CSS, type ActivityListItem } from './components/ActivityRow';

const CITIES = ['上海', '北京', '深圳', '线上'];
const CATEGORIES = ['运动', '兴趣', '户外', '益智', '亲子'];

interface Club { id: number; name: string; user_role?: string | null }
interface Banner { id: number; title?: string; image_url?: string; link_url?: string; enabled: number }

function groupByDay(list: ActivityListItem[]) {
  const groups: { key: string; date: Date; items: ActivityListItem[] }[] = [];
  for (const a of list) {
    const d = new Date(a.start_time);
    const k = dayKey(d);
    const last = groups[groups.length - 1];
    if (last && last.key === k) last.items.push(a);
    else groups.push({ key: k, date: d, items: [a] });
  }
  return groups;
}

function mondayOf(d: Date) {
  const w = wall(d); // the week runs Monday–Sunday in China time
  return fromWall(w.y, w.m, w.d - ((w.wd + 6) % 7), 12);
}

export default function DiscoverPage() {
  const { t, lang, city, cat } = useI18n();
  const me = useMe();
  const [activities, setActivities] = useState<ActivityListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    fetch('/api/activities')
      .then(r => r.json())
      .then(d => setActivities((d.activities || []).filter((a: ActivityListItem) => a.status !== 'draft')))
      .finally(() => setLoading(false));
    fetch('/api/banners').then(r => r.json()).then(d => setBanners((d.banners || []).filter((b: Banner) => b.enabled === 1))).catch(() => {});
  }, [lang]);

  useEffect(() => {
    const q = me.userId ? `?user_id=${encodeURIComponent(me.userId)}` : '';
    fetch(`/api/clubs${q}`).then(r => r.json()).then(d => setClubs(d.clubs || [])).catch(() => {});
  }, [me.userId, lang]);

  const myActivityIds = useMemo(
    () => new Set(me.registrations.filter(r => isActiveReg(r.reg_status)).map(r => r.activity_id)),
    [me.registrations],
  );

  const filtered = useMemo(() => activities.filter(a =>
    (!catFilter || a.category === catFilter) &&
    (!cityFilter || a.location === cityFilter || a.location === '线上'),
  ), [activities, catFilter, cityFilter]);

  const byStart = (x: ActivityListItem, y: ActivityListItem) => +new Date(x.start_time) - +new Date(y.start_time);
  const upcoming = filtered.filter(a => getDisplayStatus(a).key !== 'ended').sort(byStart);
  const past = filtered.filter(a => getDisplayStatus(a).key === 'ended').sort((x, y) => byStart(y, x)).slice(0, 30);

  const openCount = activities.filter(a => getDisplayStatus(a).key === 'registering').length;
  const soonCount = activities.filter(a => getDisplayStatus(a).key === 'preparing').length;

  const now = new Date();
  const next = me.registrations
    .filter(r => isActiveReg(r.reg_status) && new Date(r.end_time) > now)
    .sort((x, y) => +new Date(x.start_time) - +new Date(y.start_time))[0];
  const myClubs = clubs.filter(c => c.user_role);
  const upcomingByClub = (clubId: number) => activities.filter(a => a.club_id === clubId && getDisplayStatus(a).key !== 'ended').length;

  const dayBlock = (g: { key: string; date: Date; items: ActivityListItem[] }) => (
    <div key={g.key} className="day">
      <div className="day-head">
        <div className="day-small">{weekday(g.date, lang).toUpperCase()}</div>
        <div className="day-num display">{dayOfMonth(g.date)}</div>
        <div className="day-small">{monthShort(g.date, lang)}</div>
      </div>
      <div style={{ flex: '1 1 auto', minWidth: 0 }}>
        {g.items.map(a => <ActivityRow key={a.id} a={a} mine={myActivityIds.has(a.id)} />)}
      </div>
    </div>
  );

  return (
    <div>
      <style>{`
        ${ACTIVITY_ROW_CSS}
        .day { display: flex; gap: 28px; padding: 24px 0; border-bottom: 1px solid var(--rule); }
        .day-head { width: 72px; flex: none; }
        .day-small { font-size: 12px; font-weight: 600; color: var(--muted); }
        .day-num { font-size: 48px; font-weight: 700; line-height: 1; }
        .aside-card { display: block; text-decoration: none; border: 1px solid var(--ink); padding: 16px; color: var(--ink); }
        .aside-card:hover { border-color: var(--accent); }
        .aside-link { display: flex; justify-content: space-between; gap: 12px; text-decoration: none; padding: 12px 0; border-top: 1px solid var(--rule); font-size: 14px; color: var(--ink); }
        .aside-link:last-child { border-bottom: 1px solid var(--rule); }
        .aside-link:hover { color: var(--accent); }
        @media (max-width: 640px) {
          .day { flex-direction: column; gap: 8px; padding: 20px 0; }
          .day-head { width: auto; display: flex; align-items: baseline; gap: 8px; }
          .day-num { font-size: 28px; }
        }
      `}</style>

      <section className="wrap" style={{ paddingTop: 48, paddingBottom: 24, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 24 }}>
        <div style={{ flex: '999 1 520px', minWidth: 0 }}>
          <p style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 600, color: '#C2410C' }}>
            {t('weekOf', { date: shortDate(mondayOf(now), lang) })}
          </p>
          <h1 className="display" style={{ margin: 0, fontWeight: 700, fontSize: 'clamp(40px, 7vw, 64px)', lineHeight: 1 }}>
            {t('heroTitle1')}<br />{t('heroTitle2')}
          </h1>
        </div>
        <div style={{ flex: '1 1 260px', display: 'flex', gap: 32 }}>
          {[[openCount, 'statOpen'], [soonCount, 'statSoon'], [clubs.length, 'statClubs']].map(([n, k]) => (
            <div key={k as string}>
              <div className="display num" style={{ fontSize: 40, fontWeight: 700 }}>{loading ? '–' : n}</div>
              <div className="muted" style={{ fontSize: 13 }}>{t(k as 'statOpen')}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 28px', paddingBottom: 20, borderBottom: '1px solid #E4E4E4' }}>
        <div role="group" aria-label="City" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="chip" aria-pressed={cityFilter === null} onClick={() => setCityFilter(null)}>{t('allCities')}</button>
          {CITIES.map(c => (
            <button key={c} type="button" className="chip" aria-pressed={cityFilter === c} onClick={() => setCityFilter(c)}>{city(c)}</button>
          ))}
        </div>
        <div role="group" aria-label="Type" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="chip" aria-pressed={catFilter === null} onClick={() => setCatFilter(null)}>{t('allTypes')}</button>
          {CATEGORIES.map(c => (
            <button key={c} type="button" className="chip" aria-pressed={catFilter === c} onClick={() => setCatFilter(c)}>{cat(c)}</button>
          ))}
        </div>
      </section>

      <div className="wrap" style={{ paddingTop: 8, paddingBottom: 64, display: 'flex', flexWrap: 'wrap', gap: 48 }}>
        <div style={{ flex: '999 1 600px', minWidth: 0 }}>
          {loading ? (
            <div style={{ paddingTop: 24 }}><Skeleton active paragraph={{ rows: 8 }} /></div>
          ) : upcoming.length === 0 ? (
            <p className="muted" style={{ padding: '48px 0', fontSize: 15 }}>{t('noActivities')}</p>
          ) : (
            groupByDay(upcoming).map(dayBlock)
          )}

          {!loading && past.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <button type="button" className="btn" onClick={() => setShowPast(v => !v)} aria-expanded={showPast}>
                {showPast ? t('hidePast') : t('showPast', { n: past.length })}
              </button>
              {showPast && (
                <div style={{ marginTop: 8 }}>
                  <h2 className="section-label" style={{ marginTop: 24 }}>{t('pastActivities')}</h2>
                  {groupByDay(past).map(dayBlock)}
                </div>
              )}
            </div>
          )}
        </div>

        <aside style={{ flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 28, paddingTop: 24 }}>
          {me.isBlacklisted ? (
            <div className="warn"><b>{t('bannedTitle')}</b>{t('bannedBody')}</div>
          ) : me.consecutiveAbsences >= 2 ? (
            <div className="warn"><b>{t('noShowsTitle', { n: me.consecutiveAbsences })}</b>{t('noShowsBody')}</div>
          ) : null}

          {me.userId && (
            <div>
              <h2 className="section-label">{t('yourNext')}</h2>
              {next ? (
                <Link href={`/activity/${next.activity_id}`} className="aside-card">
                  <div className="muted" style={{ fontSize: 12 }}>{dateTime(next.start_time, lang)} · {city(next.location)}</div>
                  <div style={{ fontSize: 16, fontWeight: 600, marginTop: 4 }}>{next.title}</div>
                  <div style={{ fontSize: 13, marginTop: 10, display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ width: 8, height: 8, background: '#111111', borderRadius: '50%', flex: 'none' }} />
                    {next.reg_status === 'success' ? t('regSuccess') : next.reg_status === 'attended' ? t('regAttended') : t('regPending')}
                  </div>
                </Link>
              ) : (
                <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('nothingBooked')}</p>
              )}
            </div>
          )}

          {myClubs.length > 0 && (
            <div>
              <h2 className="section-label">{t('yourClubs')}</h2>
              <div>
                {myClubs.map(c => (
                  <Link key={c.id} href={`/clubs/${c.id}`} className="aside-link">
                    <span>{c.name}</span>
                    <span className="muted">{t('upcomingN', { n: upcomingByClub(c.id) })}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {banners.length > 0 && (
            <div>
              <h2 className="section-label">{t('announcements')}</h2>
              <div>
                {banners.map(b => (
                  <a key={b.id} href={b.link_url || '#'} target={b.link_url ? '_blank' : undefined} rel="noreferrer" className="aside-link" style={{ flexDirection: 'column' }}>
                    {b.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={b.image_url} alt="" style={{ width: '100%', aspectRatio: '16 / 5', objectFit: 'cover', display: 'block' }} />
                    ) : null}
                    <span>{b.title || (lang === 'zh' ? '公告' : 'Announcement')} <span aria-hidden="true">→</span></span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

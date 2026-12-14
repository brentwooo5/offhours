'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { useViewer } from '@/lib/useViewer';
import { dayOfMonth, downloadIcs, monthShort, pct, timeRange, weekday } from '@/lib/format';
import { wall } from '@/lib/tz';
import { EmptyNote, Gate, Ledger, Pill, RegPill, Segments } from '@/app/components/manage/ui';

interface Reg {
  id: number; reg_status: string; created_at: string; activity_id: number; title: string; category: string; location: string;
  start_time: string; end_time: string; activity_status: string; organizer_name: string; registration_mode: string;
}
interface Profile {
  user: { id: number; name: string; email: string | null; image: string | null; role: string };
  registrations: Reg[];
  stats: { total: number; active: number; attended: number; absent: number; cancelled: number };
  consecutive_absences: number;
  is_blacklisted: boolean;
}
interface ClubRow { id: number; name: string; category: string; location: string; user_role: string | null }

type Hist = 'all' | 'attended' | 'absent' | 'cancelled' | 'failed';
const HIST_MATCH: Record<Exclude<Hist, 'all'>, string[]> = {
  attended: ['attended'], absent: ['absent'], cancelled: ['cancelled', 'transferred'], failed: ['failed'],
};

export default function ProfilePage() {
  const viewer = useViewer();
  return <Gate viewer={viewer} need="signedIn"><Me key={viewer.user?.id} isAdmin={viewer.isAdmin} isLeader={viewer.isLeader} /></Gate>;
}

function Me({ isAdmin, isLeader }: { isAdmin: boolean; isLeader: boolean }) {
  const { t, lang, city, cat } = useI18n();
  const prof = useFetch<Profile | null>('/api/profile', (j) => j as Profile, null);
  const clubs = useFetch<ClubRow[]>('/api/clubs?user_id=1', (j) => ((j as { clubs?: ClubRow[] }).clubs ?? []).filter((c) => c.user_role), []);
  const [hist, setHist] = useState<Hist>('all');
  const [now] = useState(() => Date.now());

  const p = prof.data;
  const regs = useMemo(() => p?.registrations ?? [], [p]);
  const upcoming = regs.filter((r) => ['pending', 'success'].includes(r.reg_status) && new Date(r.end_time).getTime() > now)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const past = regs.filter((r) => !upcoming.includes(r)).sort((a, b) => b.start_time.localeCompare(a.start_time));
  const histCount = (h: Exclude<Hist, 'all'>) => past.filter((r) => HIST_MATCH[h].includes(r.reg_status)).length;
  const shown = hist === 'all' ? past : past.filter((r) => HIST_MATCH[hist].includes(r.reg_status));

  // Group history by month, newest first.
  const groups = (() => {
    const out: { key: string; label: string; items: Reg[] }[] = [];
    shown.forEach((r) => {
      const d = new Date(r.start_time);
      const { y, m } = wall(d);
      const key = `${y}-${m}`;
      let g = out[out.length - 1];
      if (!g || g.key !== key) {
        g = { key, label: lang === 'zh' ? `${y} 年 ${m} 月` : `${monthShort(d, lang)} ${y}`, items: [] };
        out.push(g);
      }
      g.items.push(r);
    });
    return out;
  })();

  if (prof.loading || !p) return <div className="wrap" style={{ paddingTop: 48 }}><div className="skel" style={{ height: 96, marginBottom: 24 }} /><div className="skel" style={{ height: 240 }} /></div>;

  const { user, stats } = p;
  const showRate = stats.attended + stats.absent > 0 ? stats.attended / (stats.attended + stats.absent) : null;
  const roleKey = user.role === 'admin' ? 'roleAdmin' : isLeader ? 'roleLeader' : 'roleEmployee';

  return (
    <div className="wrap">
      <style>{`
        .pf-head { display: flex; align-items: center; gap: 20px; padding: 40px 0 28px; border-bottom: 1px solid var(--ink); flex-wrap: wrap; }
        .pf-avatar { width: 72px; height: 72px; background: #F2F2F2; display: block; flex: none; }
        .pf-links { margin-left: auto; display: flex; flex-direction: column; gap: 6px; align-items: flex-end; font-size: 14px; }
        .pf-links a { color: var(--ink); font-weight: 500; text-decoration: none; border-bottom: 1px solid var(--ink); }
        .pf-grid { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 48px; align-items: start; }
        .pf-row { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 16px; align-items: center; padding: 14px 0; border-bottom: 1px solid var(--rule); }
        .pf-date { line-height: 1.1; }
        .pf-date b { display: block; font-family: var(--font-display); font-size: 22px; font-weight: 600; }
        .pf-date span { font-size: 12px; color: var(--muted); white-space: nowrap; }
        .pf-date-sm b { font-size: 16px; }
        .pf-month { font-size: 13px; font-weight: 600; padding: 20px 0 6px; border-bottom: 1px solid var(--ink); }
        .pf-clubs { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--ink); }
        .pf-clubs li { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--rule); }
        @media (max-width: 960px) { .pf-grid { grid-template-columns: 1fr; } .pf-links { margin-left: 0; align-items: flex-start; } }
      `}</style>

      <header className="pf-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {user.image ? <img src={user.image} alt="" className="pf-avatar" /> : <span className="pf-avatar" aria-hidden="true" />}
        <div style={{ minWidth: 0 }}>
          <h1 className="mg-title" style={{ margin: 0 }}>{user.name}</h1>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
            <Pill tone={user.role === 'admin' ? 'ink' : isLeader ? 'accent' : 'line'}>{t(roleKey)}</Pill>
            <span className="muted" style={{ fontSize: 14 }}>{user.email}</span>
          </div>
        </div>
        {(isLeader || isAdmin) && (
          <nav className="pf-links" aria-label={t('mgManage')}>
            {(isLeader || isAdmin) && <Link href="/leader">{t('goManage')}</Link>}
            {isAdmin && <Link href="/admin">{t('goAdmin')}</Link>}
          </nav>
        )}
      </header>

      <div className="mg-body">
        {p.is_blacklisted ? (
          <div className="warn" role="alert" style={{ marginBottom: 24, borderColor: 'var(--bad)' }}><b>{t('warnBlacklistedTitle')}</b>{t('warnBlacklisted')}</div>
        ) : p.consecutive_absences > 0 ? (
          <div className="warn" role="status" style={{ marginBottom: 24 }}><b>{t('warnAbsencesTitle', { n: p.consecutive_absences })}</b>{t('warnAbsences')}</div>
        ) : null}

        <Ledger items={[
          { label: t('lgTotal'), value: stats.total },
          { label: t('lgComingUp'), value: upcoming.length, tone: upcoming.length ? 'accent' : undefined },
          { label: t('lgAttended'), value: stats.attended },
          { label: t('lgRate'), value: pct(showRate), note: t('rateNote', { a: stats.attended, b: stats.absent }), tone: showRate != null && showRate < 0.8 ? 'bad' : undefined },
        ]} />

        <div className="pf-grid">
          <div style={{ minWidth: 0 }}>
            <section className="mg-section">
              <div className="mg-section-head"><h2>{t('comingUp')}</h2></div>
              {upcoming.length === 0 ? (
                <EmptyNote action={<Link href="/" className="btn">{t('findSomething')}</Link>}>{t('nothingComingUp')}</EmptyNote>
              ) : (
                <div style={{ borderTop: '1px solid var(--ink)' }}>
                  {upcoming.map((r) => {
                    const d = new Date(r.start_time);
                    return (
                      <div key={r.id} className="pf-row">
                        <div className="pf-date num"><b>{dayOfMonth(d)}</b><span>{monthShort(d, lang)} · {weekday(d, lang)}</span></div>
                        <div style={{ minWidth: 0 }}>
                          <Link href={`/activity/${r.activity_id}`} className="cell-title">{r.title}</Link>
                          <div className="cell-meta">{[timeRange(r.start_time, r.end_time, lang), city(r.location), cat(r.category)].join(' · ')}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <RegPill status={r.reg_status} />
                          <button type="button" className="btn-link" onClick={() => downloadIcs({ id: r.activity_id, title: r.title, start_time: r.start_time, end_time: r.end_time, location: city(r.location) })}>{t('btnCalendar')}</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="mg-section">
              <div className="mg-section-head"><h2>{t('history')}</h2></div>
              <div className="mg-toolbar">
                <Segments<Hist> label={t('history')} value={hist} onChange={setHist} items={[
                  { value: 'all', label: t('histAll'), count: past.length },
                  { value: 'attended', label: t('histAttended'), count: histCount('attended') },
                  { value: 'absent', label: t('histNoShows'), count: histCount('absent') },
                  { value: 'cancelled', label: t('histCancelled'), count: histCount('cancelled') },
                  ...(histCount('failed') ? [{ value: 'failed' as Hist, label: t('histNotSelected'), count: histCount('failed') }] : []),
                ]} />
              </div>
              {groups.length === 0 ? <p className="muted" style={{ fontSize: 14 }}>{t('histEmpty')}</p> : groups.map((g) => (
                <div key={g.key}>
                  <div className="pf-month">{g.label}</div>
                  {g.items.map((r) => (
                    <div key={r.id} className="pf-row">
                      <div className="pf-date pf-date-sm num"><b>{dayOfMonth(new Date(r.start_time))}</b><span>{weekday(new Date(r.start_time), lang)}</span></div>
                      <div style={{ minWidth: 0 }}>
                        <Link href={`/activity/${r.activity_id}`} className="cell-title">{r.title}</Link>
                        <div className="cell-meta">{[city(r.location), cat(r.category)].join(' · ')}</div>
                      </div>
                      <RegPill status={r.reg_status === 'success' ? 'attended' : r.reg_status} />
                    </div>
                  ))}
                </div>
              ))}
            </section>
          </div>

          <aside className="mg-section">
            <div className="mg-section-head"><h2>{t('myClubs')}</h2></div>
            {clubs.loading ? <div className="skel" style={{ height: 120 }} /> : clubs.data.length === 0 ? (
              <p className="muted" style={{ fontSize: 14 }}>{t('noClubsJoined')} <Link href="/clubs" style={{ color: 'var(--ink)' }}>{t('browseClubs')}</Link></p>
            ) : (
              <ul className="pf-clubs">
                {clubs.data.map((c) => (
                  <li key={c.id}>
                    <div style={{ minWidth: 0 }}>
                      <Link href={`/clubs/${c.id}`} className="cell-title">{c.name}</Link>
                      <div className="cell-meta">{cat(c.category)}</div>
                    </div>
                    {c.user_role && c.user_role !== 'member' && <Pill tone="accent">{t('roleLeader')}</Pill>}
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

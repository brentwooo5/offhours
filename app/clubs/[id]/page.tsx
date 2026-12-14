'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { Skeleton } from 'antd';
import { getDisplayStatus } from '@/lib/activity-status';
import { useI18n } from '@/lib/i18n';
import { dayKey, dayOfMonth, monthShort, weekday } from '@/lib/format';
import { isActiveReg, useMe } from '@/lib/useMe';
import ActivityRow, { ACTIVITY_ROW_CSS, type ActivityListItem } from '../../components/ActivityRow';

interface Club {
  id: number;
  name: string;
  location: string;
  category: string;
  description?: string | null;
  member_count?: number | null;
}

export default function ClubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, lang, city, cat } = useI18n();
  const me = useMe();
  const [club, setClub] = useState<Club | null>(null);
  const [activities, setActivities] = useState<ActivityListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch(`/api/clubs/${id}`).then(r => (r.ok ? r.json() : null)),
      fetch(`/api/activities?club_id=${encodeURIComponent(id)}`).then(r => r.json()),
    ]).then(([c, a]) => {
      setClub(c?.club ?? null);
      setActivities((a.activities || []).filter((x: ActivityListItem) => x.status !== 'draft'));
    }).finally(() => setLoading(false));
  }, [id, lang]);

  if (loading) return <div className="wrap" style={{ paddingTop: 40 }}><Skeleton active paragraph={{ rows: 8 }} /></div>;
  if (!club) {
    return (
      <div className="wrap" style={{ paddingTop: 40 }}>
        <p style={{ fontSize: 16 }}>{t('clubNotFound')}</p>
        <Link href="/clubs" className="btn">{t('allClubs')}</Link>
      </div>
    );
  }

  const mine = new Set(me.registrations.filter(r => isActiveReg(r.reg_status)).map(r => r.activity_id));
  const upcoming = activities
    .filter(a => getDisplayStatus(a).key !== 'ended')
    .sort((x, y) => +new Date(x.start_time) - +new Date(y.start_time));

  return (
    <div className="wrap" style={{ paddingTop: 28, paddingBottom: 72 }}>
      <style>{`
        ${ACTIVITY_ROW_CSS}
        .cday { display: flex; gap: 24px; padding: 20px 0; border-bottom: 1px solid var(--rule); }
        .cday-head { width: 64px; flex: none; }
        @media (max-width: 640px) { .cday { flex-direction: column; gap: 4px; } .cday-head { width: auto; display: flex; gap: 8px; align-items: baseline; } }
      `}</style>
      <Link href="/clubs" className="muted" style={{ fontSize: 14, textDecoration: 'none' }}>{t('allClubs')}</Link>

      <div style={{ display: 'flex', gap: 20, alignItems: 'center', marginTop: 24, flexWrap: 'wrap' }}>
        <span className="display" style={{ width: 72, height: 72, flex: 'none', background: '#111111', color: '#FFFFFF', fontWeight: 700, fontSize: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {club.name.slice(0, 2).toUpperCase()}
        </span>
        <div style={{ minWidth: 0 }}>
          <h1 className="display" style={{ margin: 0, fontSize: 'clamp(32px, 5vw, 48px)', fontWeight: 700, lineHeight: 1.05 }}>{club.name}</h1>
          <div className="muted" style={{ fontSize: 15, marginTop: 6 }}>
            {city(club.location)} · {cat(club.category)}{club.member_count ? ` · ${t('members', { n: club.member_count })}` : ''}
          </div>
        </div>
      </div>
      {club.description ? <p style={{ margin: '20px 0 0', fontSize: 16, lineHeight: 1.65, maxWidth: 680 }}>{club.description}</p> : null}

      <section style={{ marginTop: 40, maxWidth: 900 }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 600 }}>{t('upcomingEvents')}</h2>
        {upcoming.length === 0 ? (
          <p className="muted" style={{ fontSize: 15 }}>{t('noUpcoming')}</p>
        ) : upcoming.map((a, i) => {
          const d = new Date(a.start_time);
          const showDay = i === 0 || dayKey(new Date(upcoming[i - 1].start_time)) !== dayKey(d);
          return showDay ? (
            <div key={a.id} className="cday">
              <div className="cday-head">
                <div style={{ fontSize: 12, fontWeight: 600 }} className="muted">{weekday(d, lang).toUpperCase()}</div>
                <div className="display" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1 }}>{dayOfMonth(d)}</div>
                <div style={{ fontSize: 12, fontWeight: 600 }} className="muted">{monthShort(d, lang)}</div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                {upcoming.filter(x => dayKey(new Date(x.start_time)) === dayKey(d)).map(x => (
                  <ActivityRow key={x.id} a={x} mine={mine.has(x.id)} showClub={false} />
                ))}
              </div>
            </div>
          ) : null;
        })}
      </section>
    </div>
  );
}

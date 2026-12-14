'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Skeleton } from 'antd';
import { getDisplayStatus } from '@/lib/activity-status';
import { useI18n } from '@/lib/i18n';
import { useMe } from '@/lib/useMe';
import type { ActivityListItem } from '../components/ActivityRow';

interface Club {
  id: number;
  name: string;
  location: string;
  category: string;
  description?: string | null;
  member_count?: number | null;
  user_role?: string | null;
}

export default function ClubsPage() {
  const { t, lang, city, cat } = useI18n();
  const me = useMe();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [activities, setActivities] = useState<ActivityListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!me.ready) return;
    const q = me.userId ? `?user_id=${encodeURIComponent(me.userId)}` : '';
    Promise.all([
      fetch(`/api/clubs${q}`).then(r => r.json()),
      fetch('/api/activities').then(r => r.json()),
    ]).then(([c, a]) => {
      setClubs(c.clubs || []);
      setActivities(a.activities || []);
    }).finally(() => setLoading(false));
  }, [me.ready, me.userId, lang]);

  const upcoming = useMemo(() => {
    const m = new Map<number, number>();
    for (const a of activities) {
      if (a.club_id != null && a.status !== 'draft' && getDisplayStatus(a).key !== 'ended') m.set(a.club_id, (m.get(a.club_id) ?? 0) + 1);
    }
    return m;
  }, [activities]);

  const byCity = useMemo(() => {
    const groups = new Map<string, Club[]>();
    for (const c of clubs) {
      if (!groups.has(c.location)) groups.set(c.location, []);
      groups.get(c.location)!.push(c);
    }
    return [...groups.entries()];
  }, [clubs]);

  return (
    <div className="wrap" style={{ paddingTop: 48, paddingBottom: 72 }}>
      <style>{`
        .club-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0 32px; }
        .club-item { display: flex; flex-direction: column; gap: 4px; padding: 18px 0; border-top: 1px solid var(--rule); text-decoration: none; color: var(--ink); }
        .club-item:hover .club-name { color: var(--accent); }
      `}</style>
      <h1 className="display" style={{ margin: 0, fontSize: 'clamp(36px, 6vw, 56px)', fontWeight: 700, lineHeight: 1 }}>{t('clubsTitle')}</h1>
      <p className="muted" style={{ margin: '12px 0 0', fontSize: 16 }}>{t('clubsIntro')}</p>

      {loading ? (
        <div style={{ marginTop: 32 }}><Skeleton active paragraph={{ rows: 8 }} /></div>
      ) : byCity.map(([loc, list]) => (
        <section key={loc} style={{ marginTop: 40 }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 600 }}>{city(loc)} <span className="muted" style={{ fontWeight: 400 }}>· {list.length}</span></h2>
          <div className="club-grid">
            {list.map(c => (
              <Link key={c.id} href={`/clubs/${c.id}`} className="club-item">
                <span className="club-name" style={{ fontSize: 17, fontWeight: 600 }}>
                  {c.name}
                  {c.user_role ? <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 600, color: '#C2410C' }}>{c.user_role === 'leader' ? t('leaderLabel') : t('joined')}</span> : null}
                </span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {cat(c.category)}{c.member_count ? ` · ${t('members', { n: c.member_count })}` : ''} · {t('upcomingN', { n: upcoming.get(c.id) ?? 0 })}
                </span>
                {c.description ? <span style={{ fontSize: 14, lineHeight: 1.5, marginTop: 4 }}>{c.description}</span> : null}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

'use client';

import React, { useMemo, useState } from 'react';
import { DatePicker, Select, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { money, pct } from '@/lib/format';
import { wall } from '@/lib/tz';
import { Attention, Ledger, Meter, Segments, type AttnItem } from '@/app/components/manage/ui';

type Period = 'all' | 'year' | 'month' | 'custom';

interface ClubStat {
  club_id: number; club_name: string; category: string; activity_count: number; registration_count: number;
  attended_count: number; absent_count: number; attendance_rate: number | null; budget_used: number; annual_budget: number;
  budget_ratio: number | null; unique_participants: number;
}
interface Stats {
  totalActivities: number; totalRegistrations: number; uniqueParticipants: number; totalAttended: number;
  avgAttendanceRate: number; totalBudgetUsed: number; clubStats: ClubStat[];
  monthlyTrend: { month: string; activity_count: number; registration_count: number }[];
  categoryStats: { category: string; activity_count: number; registration_count: number }[];
}

const INK = '#111111', ACCENT = '#C2410C', RULE = '#E4E4E4', MUTED = '#5C5C5C';

export default function AdminOverview() {
  const { t, lang, cat } = useI18n();
  const now = new Date();
  const [period, setPeriod] = useState<Period>('year');
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [clubId, setClubId] = useState<number | undefined>();

  const qs = new URLSearchParams();
  if (clubId) qs.set('club_id', String(clubId));
  if (period === 'year' || period === 'month') qs.set('year', String(wall(now).y));
  if (period === 'month') qs.set('month', String(wall(now).m));
  if (period === 'custom' && range?.[0]) qs.set('start_date', range[0].format('YYYY-MM-DD'));
  if (period === 'custom' && range?.[1]) qs.set('end_date', range[1].format('YYYY-MM-DD'));

  const stats = useFetch<Stats | null>(`/api/stats?${qs}`, (j) => j as Stats, null);
  const clubs = useFetch<{ id: number; name: string }[]>('/api/clubs', (j) => (j as { clubs?: { id: number; name: string }[] }).clubs ?? [], []);
  const claims = useFetch<{ status: string }[]>('/api/budget/claims', (j) => (j as { claims?: { status: string }[] }).claims ?? [], []);
  const blacklist = useFetch<unknown[]>('/api/admin/blacklist', (j) => (j as { blacklist?: unknown[] }).blacklist ?? [], []);

  const s = stats.data;
  const pending = claims.data.filter((c) => c.status === 'pending').length;
  const attention: AttnItem[] = [
    ...(pending ? [{ key: 'claims', text: t('attnClaims', { n: pending }), href: '/admin/budget', action: t('goReview') }] : []),
    ...(blacklist.data.length ? [{ key: 'bl', text: t('attnBlacklist', { n: blacklist.data.length }), href: '/admin/blacklist', action: t('goView') }] : []),
  ];

  const trend = useMemo(() => (s?.monthlyTrend ?? []).map((m) => {
    const [y, mo] = m.month.split('-').map(Number);
    return { ...m, label: lang === 'zh' ? `${mo}月` : new Date(y, mo - 1, 1).toLocaleString('en', { month: 'short' }) };
  }), [s, lang]);

  const activeClubs = (s?.clubStats ?? []).filter((c) => c.activity_count > 0).length;
  const catTotal = (s?.categoryStats ?? []).reduce((n, c) => n + c.activity_count, 0);

  const columns: ColumnsType<ClubStat> = [
    { title: t('club'), dataIndex: 'club_name', render: (v: string, c) => <div style={{ minWidth: 140 }}><div className="cell-title">{v}</div><div className="cell-meta">{cat(c.category)}</div></div> },
    { title: t('colActivities'), dataIndex: 'activity_count', width: 100, align: 'right', sorter: (a, b) => a.activity_count - b.activity_count, render: (v: number) => <span className="num">{v}</span> },
    { title: t('lgSignups'), dataIndex: 'registration_count', width: 110, align: 'right', sorter: (a, b) => a.registration_count - b.registration_count, defaultSortOrder: 'descend', render: (v: number) => <span className="num">{v}</span> },
    { title: t('colPeople'), dataIndex: 'unique_participants', width: 90, align: 'right', sorter: (a, b) => a.unique_participants - b.unique_participants, render: (v: number) => <span className="num">{v}</span> },
    {
      title: t('colAttendance'), key: 'att', width: 160, sorter: (a, b) => (a.attendance_rate ?? -1) - (b.attendance_rate ?? -1),
      render: (_, c) => c.attendance_rate == null ? <span className="muted">—</span> : (
        <div><div className="num" style={{ fontSize: 13, marginBottom: 6 }}>{pct(c.attendance_rate)}</div><Meter value={c.attendance_rate} max={1} height={4} tone={c.attendance_rate < 0.8 ? 'bad' : 'ink'} /></div>
      ),
    },
    {
      title: t('colBudget'), key: 'budget', width: 200, sorter: (a, b) => (a.budget_ratio ?? -1) - (b.budget_ratio ?? -1),
      render: (_, c) => c.annual_budget > 0 ? (
        <div>
          <div className="num" style={{ fontSize: 13, marginBottom: 6 }}>{money(c.budget_used)} <span className="muted">/ {money(c.annual_budget)}</span></div>
          <Meter value={c.budget_used} max={c.annual_budget} height={4} tone={(c.budget_ratio ?? 0) > 0.8 ? 'bad' : 'ink'} />
        </div>
      ) : <span className="muted num">{c.budget_used ? money(c.budget_used) : '—'}</span>,
    },
  ];

  return (
    <>
      <Attention items={attention} />

      <div className="mg-toolbar">
        <Segments<Period> label={t('date')} value={period} onChange={setPeriod} items={[
          { value: 'all', label: t('periodAll') },
          { value: 'year', label: t('periodYear') },
          { value: 'month', label: t('periodMonth') },
          { value: 'custom', label: t('periodCustom') },
        ]} />
        {period === 'custom' && <DatePicker.RangePicker value={range} onChange={(v) => setRange(v as [Dayjs | null, Dayjs | null] | null)} />}
        <span className="grow" />
        <Select allowClear placeholder={t('allClubs')} value={clubId} onChange={setClubId} style={{ width: 200 }}
          options={clubs.data.map((c) => ({ value: c.id, label: c.name }))} showSearch={{ optionFilterProp: 'label' }} aria-label={t('club')} />
      </div>

      <Ledger loading={stats.loading} items={[
        { label: t('lgActivities'), value: s?.totalActivities ?? '—' },
        { label: t('lgSignups'), value: s?.totalRegistrations ?? '—' },
        { label: t('lgPeople'), value: s?.uniqueParticipants ?? '—' },
        { label: t('lgAttendance'), value: s ? pct(s.avgAttendanceRate) : '—' },
        { label: t('lgSpent'), value: s ? money(s.totalBudgetUsed) : '—' },
        ...(clubId ? [] : [{ label: t('lgActiveClubs'), value: s ? `${activeClubs} / ${s.clubStats.length}` : '—' }]),
      ]} />
      <p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>{t('attendanceNote')}</p>

      <section className="mg-section">
        <div className="mg-section-head"><h2>{t('trendTitle')}</h2></div>
        {stats.loading ? <div className="skel" style={{ height: 280 }} /> : trend.length === 0 ? <p className="muted">{t('noData')}</p> : (
          <div style={{ height: 280 }} role="img" aria-label={t('trendTitle')}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={RULE} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: MUTED, fontSize: 12 }} axisLine={{ stroke: INK }} tickLine={false} />
                <YAxis yAxisId="a" allowDecimals={false} tick={{ fill: MUTED, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="r" orientation="right" allowDecimals={false} tick={{ fill: MUTED, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'rgba(17,17,17,0.04)' }} contentStyle={{ borderRadius: 2, border: `1px solid ${INK}`, fontSize: 13 }} />
                <Legend iconType="square" wrapperStyle={{ fontSize: 13 }} />
                <Bar yAxisId="a" dataKey="activity_count" name={t('trendActivities')} fill={INK} maxBarSize={28} />
                <Line yAxisId="r" dataKey="registration_count" name={t('trendSignups')} stroke={ACCENT} strokeWidth={2} dot={{ r: 3, fill: ACCENT }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <div className="ov-split">
        <section className="mg-section" style={{ minWidth: 0 }}>
          <div className="mg-section-head"><h2>{t('clubsTitle2')}</h2></div>
          <Table<ClubStat>
            className="mg-table"
            rowKey="club_id"
            size="middle"
            loading={stats.loading}
            dataSource={s?.clubStats ?? []}
            columns={columns}
            pagination={false}
            locale={{ emptyText: <span className="muted">{t('noData')}</span> }}
            scroll={{ x: 760 }}
          />
        </section>

        <section className="mg-section">
          <div className="mg-section-head"><h2>{t('categoriesTitle')}</h2></div>
          {catTotal === 0 && !stats.loading ? <p className="muted">{t('noData')}</p> : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, borderTop: `1px solid ${INK}` }}>
              {[...(s?.categoryStats ?? [])].sort((a, b) => b.activity_count - a.activity_count).map((c) => (
                <li key={c.category} style={{ padding: '12px 0', borderBottom: `1px solid ${RULE}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 8, fontSize: 14 }}>
                    <span style={{ fontWeight: 600 }}>{cat(c.category)}</span>
                    <span className="num muted">{t('activitiesN', { n: c.activity_count })} · {t('signupsN', { n: c.registration_count })}</span>
                  </div>
                  <Meter value={c.activity_count} max={catTotal} height={4} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <style>{`
        .ov-split { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 40px; align-items: start; }
        @media (max-width: 1080px) { .ov-split { grid-template-columns: 1fr; } }
      `}</style>
    </>
  );
}

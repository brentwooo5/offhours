'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { App, DatePicker, Input, Popconfirm, Select, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { type Dayjs } from 'dayjs';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { toPicker } from '@/lib/tz-picker';
import type { ViewerInfo } from '@/lib/useViewer';
import { getDisplayStatus, type DisplayStatus } from '@/lib/activity-status';
import { STATUS_KEY, dateTime, dateTimeShort, hhmm, modeKey, sameDay } from '@/lib/format';
import { downloadCsv, todayStr } from '@/app/lib/export';
import { Attention, EmptyNote, Meter, Pill, REG_STATUS, Segments, type AttnItem, type Tone } from '@/app/components/manage/ui';
import LeaderFrame from './LeaderFrame';
import ActivityEditor, { CITIES, type ClubOption, type EditableActivity } from './ActivityEditor';

interface Row extends EditableActivity {
  registered_count: number;
  club_name?: string | null;
  non_intern_quota?: number | null;
}

type Seg = 'upcoming' | 'drafts' | 'past' | 'all';
interface EditorState { open: boolean; activity: EditableActivity | null; n: number }

const STATUS_TONE: Record<DisplayStatus['key'], Tone> = {
  registering: 'accent', preparing: 'line', pending_start: 'ink', ongoing: 'ok', ended: 'muted',
};

export default function LeaderPage() {
  const [editor, setEditor] = useState<EditorState>({ open: false, activity: null, n: 0 });
  return (
    <LeaderFrame actions={() => (
      <button type="button" className="btn btn-primary" onClick={() => setEditor((e) => ({ open: true, activity: null, n: e.n + 1 }))}>
        <PlusIcon /> <Label k="newActivity" />
      </button>
    )}>
      {(viewer) => <Activities viewer={viewer} editor={editor} setEditor={setEditor} />}
    </LeaderFrame>
  );
}

function Label({ k }: { k: 'newActivity' }) { const { t } = useI18n(); return <>{t(k)}</>; }
const PlusIcon = () => <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2" /></svg>;

function Activities({ viewer, editor, setEditor }: {
  viewer: ViewerInfo;
  editor: EditorState;
  setEditor: React.Dispatch<React.SetStateAction<EditorState>>;
}) {
  const { t, lang, city, cat } = useI18n();
  const { message } = App.useApp();
  const list = useFetch<Row[]>(`/api/activities?role=${viewer.isAdmin ? 'admin' : 'leader'}`, (j) => (j as { activities?: Row[] }).activities ?? [], []);
  const rows = list.data;
  const loading = list.loading;
  const load = list.reload;
  const allClubs = useFetch<ClubOption[]>('/api/clubs', (j) => (j as { clubs?: ClubOption[] }).clubs ?? [], []);
  const clubs = useMemo(() => {
    const mine = new Set(viewer.managedClubs.map((c) => c.id));
    return viewer.isAdmin ? allClubs.data : allClubs.data.filter((c) => mine.has(c.id));
  }, [allClubs.data, viewer]);
  const [drawChecks, setDrawChecks] = useState<Record<number, boolean>>({});
  const [now] = useState(() => Date.now());

  const [seg, setSeg] = useState<Seg>('upcoming');
  const [q, setQ] = useState('');
  const [clubFilter, setClubFilter] = useState<number | undefined>();
  const [cityFilter, setCityFilter] = useState<string | undefined>();
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [selected, setSelected] = useState<React.Key[]>([]);
  const [exporting, setExporting] = useState(false);

  // Lottery activities whose sign-up has closed: check which still have entries waiting for the draw.
  const drawCandidates = useMemo(() => rows.filter((a) => a.registration_mode === 'lottery' && a.status === 'published'
    && getDisplayStatus(a).key === 'pending_start' && a.registered_count > 0), [rows]);
  useEffect(() => {
    let cancelled = false;
    drawCandidates.forEach((a) => {
      fetch(`/api/activities/${a.id}/registrations`).then((r) => r.json())
        .then((d) => {
          const due = ((d.registrations || []) as { reg_status: string }[]).some((r) => r.reg_status === 'pending');
          if (!cancelled) setDrawChecks((m) => ({ ...m, [a.id]: due }));
        })
        .catch(() => {});
    });
    return () => { cancelled = true; };
  }, [drawCandidates]);
  const drawsDue = drawCandidates.filter((a) => drawChecks[a.id]);

  const status = (a: Row) => getDisplayStatus(a).key;
  const segOf = (a: Row): Exclude<Seg, 'all'> => a.status === 'draft' ? 'drafts' : status(a) === 'ended' ? 'past' : 'upcoming';
  const counts = useMemo(() => {
    const c = { upcoming: 0, drafts: 0, past: 0, all: rows.length };
    rows.forEach((a) => { c[segOf(a)]++; });
    return c;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rows.filter((a) => {
      if (seg !== 'all' && segOf(a) !== seg) return false;
      if (needle && !a.title.toLowerCase().includes(needle) && !(a.club_name ?? '').toLowerCase().includes(needle)) return false;
      if (clubFilter && a.club_id !== clubFilter) return false;
      if (cityFilter && a.location !== cityFilter) return false;
      if (range?.[0] && range?.[1]) {
        const s = toPicker(a.start_time);
        if (s.isBefore(range[0].startOf('day')) || s.isAfter(range[1].endOf('day'))) return false;
      }
      return true;
    });
    const asc = seg === 'upcoming' || seg === 'drafts';
    return list.sort((x, y) => (asc ? 1 : -1) * (new Date(x.start_time).getTime() - new Date(y.start_time).getTime()));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, seg, q, clubFilter, cityFilter, range]);

  const filtersOn = !!(q || clubFilter || cityFilter || range);
  const resetFilters = () => { setQ(''); setClubFilter(undefined); setCityFilter(undefined); setRange(null); };

  const attention: AttnItem[] = [
    ...drawsDue.map((a) => ({ key: `draw-${a.id}`, text: t('attnDraw', { title: a.title }), href: `/activity/${a.id}/registrations`, action: t('goRunDraw') })),
    ...rows.filter((a) => a.status === 'published' && sameDay(new Date(a.start_time), new Date(now)) && new Date(a.end_time).getTime() > now)
      .map((a) => ({ key: `today-${a.id}`, text: t('attnToday', { title: a.title, time: hhmm(new Date(a.start_time)) }), href: `/activity/${a.id}/registrations#checkin`, action: t('goCheckin') })),
    ...(counts.drafts > 0 ? [{ key: 'drafts', text: t('attnDrafts', { n: counts.drafts }), onClick: () => setSeg('drafts'), action: t('goDrafts') }] : []),
  ];

  const duplicate = async (id: number) => {
    const res = await fetch(`/api/activities/${id}/copy`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(data.error || t('failed'));
    message.success(t('duplicated'));
    setSeg('drafts');
    load();
  };

  const remove = async (id: number) => {
    const res = await fetch(`/api/activities/${id}`, { method: 'DELETE' });
    if (!res.ok) { const d = await res.json().catch(() => ({})); return message.error(d.error || t('failed')); }
    message.success(t('deleted'));
    setSelected((s) => s.filter((k) => k !== id));
    load();
  };

  const chosen = () => rows.filter((a) => selected.includes(a.id));

  const exportSignups = async () => {
    setExporting(true);
    try {
      const out: string[][] = [[t('colActivity'), t('colNo'), t('name'), t('email'), t('colSignedUpAt'), t('status')]];
      for (const a of chosen()) {
        const d = await fetch(`/api/activities/${a.id}/registrations`).then((r) => r.json());
        ((d.registrations || []) as { user_name: string; user_email: string | null; created_at: string; reg_status: string }[]).forEach((r, i) => {
          out.push([a.title, String(i + 1), r.user_name, r.user_email ?? '', dateTimeShort(r.created_at, lang), REG_STATUS[r.reg_status] ? t(REG_STATUS[r.reg_status].key) : r.reg_status]);
        });
      }
      downloadCsv(`${lang === 'zh' ? '报名表' : 'sign-ups'}_${todayStr()}.csv`, out);
      message.success(t('csvExported'));
    } catch {
      message.error(t('failed'));
    } finally {
      setExporting(false);
    }
  };

  const exportDetails = () => {
    const out: string[][] = [['ID', t('colActivity'), t('club'), t('category'), t('city'), t('fAddress'), t('fStart'), t('fEnd'), t('fRegCloses'), t('fCapacity'), t('colSignups'), t('status'), t('fMode'), t('fTransfer')]];
    chosen().forEach((a) => out.push([
      String(a.id), a.title, a.club_name ?? '', cat(a.category), city(a.location), a.address ?? '',
      dateTimeShort(a.start_time, lang), dateTimeShort(a.end_time, lang),
      a.registration_deadline ? dateTimeShort(a.registration_deadline, lang) : '',
      a.capacity === 0 ? t('unlimited') : String(a.capacity), String(a.registered_count),
      a.status === 'draft' ? t('stDraft') : t(STATUS_KEY[status(a)]), t(modeKey(a)), a.allow_transfer ? t('transferAllowed') : t('transferNo'),
    ]));
    downloadCsv(`${lang === 'zh' ? '活动信息' : 'activities'}_${todayStr()}.csv`, out);
    message.success(t('csvExported'));
  };

  const columns: ColumnsType<Row> = [
    {
      title: t('when'), key: 'when', width: 170,
      render: (_, a) => <span className="num" style={{ fontSize: 13 }}>{dateTime(a.start_time, lang)}</span>,
    },
    {
      title: t('colActivity'), key: 'title',
      render: (_, a) => (
        <div style={{ minWidth: 200 }}>
          <Link href={`/activity/${a.id}`} className="cell-title">{a.title}</Link>
          <div className="cell-meta">{[a.club_name, city(a.location), t(modeKey(a))].filter(Boolean).join(' · ')}</div>
        </div>
      ),
    },
    {
      title: t('colSignups'), key: 'count', width: 140,
      render: (_, a) => (
        <div>
          <div className="num" style={{ fontSize: 13, marginBottom: 6 }}>{a.registered_count}{a.capacity > 0 ? ` / ${a.capacity}` : ''}</div>
          {a.capacity > 0 && <Meter value={a.registered_count} max={a.capacity} height={4} />}
        </div>
      ),
    },
    {
      title: t('status'), key: 'status', width: 130,
      render: (_, a) => a.status === 'draft' ? <Pill tone="muted">{t('stDraft')}</Pill> : <Pill tone={STATUS_TONE[status(a)]}>{t(STATUS_KEY[status(a)])}</Pill>,
    },
    {
      title: t('actions'), key: 'actions', width: 280,
      render: (_, a) => (
        <div className="row-actions">
          <Link href={`/activity/${a.id}/registrations`} className="btn-link">{t('actSignups')}</Link>
          <button type="button" className="btn-link" onClick={() => setEditor((e) => ({ open: true, activity: a, n: e.n + 1 }))}>{t('edit')}</button>
          <button type="button" className="btn-link" onClick={() => duplicate(a.id)}>{t('actDuplicate')}</button>
          <Popconfirm title={t('confirmDeleteActivity')} okText={t('del')} cancelText={t('cancel')} okButtonProps={{ danger: true }} onConfirm={() => remove(a.id)}>
            <button type="button" className="btn-link btn-link-danger">{t('del')}</button>
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <>
      <Attention items={attention} />

      <div className="mg-toolbar">
        <Segments<Seg> label={t('status')} value={seg} onChange={(v) => { setSeg(v); setSelected([]); }} items={[
          { value: 'upcoming', label: t('segUpcoming'), count: counts.upcoming },
          { value: 'drafts', label: t('segDrafts'), count: counts.drafts },
          { value: 'past', label: t('segPast'), count: counts.past },
          { value: 'all', label: t('segAll'), count: counts.all },
        ]} />
      </div>
      <div className="mg-toolbar">
        <Input.Search allowClear placeholder={t('searchActivities')} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 240 }} />
        {clubs.length > 1 && (
          <Select allowClear placeholder={t('allClubs')} value={clubFilter} onChange={setClubFilter} style={{ width: 180 }}
            options={clubs.map((c) => ({ value: c.id, label: c.name }))} showSearch={{ optionFilterProp: 'label' }} />
        )}
        <Select allowClear placeholder={t('allCitiesShort')} value={cityFilter} onChange={setCityFilter} style={{ width: 130 }}
          options={CITIES.map((c) => ({ value: c, label: city(c) }))} />
        <DatePicker.RangePicker value={range} onChange={(v) => setRange(v as [Dayjs | null, Dayjs | null] | null)} placeholder={[t('anyDate'), t('anyDateEnd')]} />
        {filtersOn && <button type="button" className="btn-link" onClick={resetFilters}>{t('reset')}</button>}
      </div>

      {!loading && rows.length === 0 ? (
        <EmptyNote action={<button type="button" className="btn btn-primary" onClick={() => setEditor((e) => ({ open: true, activity: null, n: e.n + 1 }))}>{t('newActivity')}</button>}>
          {t('noActivitiesYet')}
        </EmptyNote>
      ) : (
        <Table<Row>
          className="mg-table"
          rowKey="id"
          size="middle"
          loading={loading}
          dataSource={filtered}
          columns={columns}
          rowClassName={(a) => (status(a) === 'ended' ? 'row-off' : '')}
          rowSelection={{ selectedRowKeys: selected, onChange: setSelected }}
          locale={{ emptyText: <span className="muted">{t('noActivitiesMatch')}</span> }}
          pagination={{ defaultPageSize: 20, showSizeChanger: true, pageSizeOptions: [10, 20, 50, 100], showTotal: (n) => t('totalN', { n }) }}
          scroll={{ x: 820 }}
        />
      )}

      {selected.length > 0 && (
        <div className="bulkbar" role="region" aria-label={t('nSelected', { n: selected.length })}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>{t('nSelected', { n: selected.length })}</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={exportSignups} disabled={exporting}>{exporting ? t('loading') : t('exportSignups')}</button>
          <button type="button" className="btn" onClick={exportDetails}>{t('exportDetails')}</button>
          <button type="button" className="btn" onClick={() => setSelected([])}>{t('clear')}</button>
        </div>
      )}

      <ActivityEditor
        key={editor.n}
        open={editor.open}
        activity={editor.activity}
        clubs={clubs}
        viewer={viewer}
        onClose={() => setEditor((e) => ({ ...e, open: false }))}
        onSaved={() => { setEditor((e) => ({ ...e, open: false })); load(); }}
      />
    </>
  );
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { App, DatePicker, Drawer, Form, Input, InputNumber, Popconfirm, Select, Table, Upload } from 'antd';
import type { UploadFile } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { dateLong, money } from '@/lib/format';
import { chinaYear, wall } from '@/lib/tz';
import { getDisplayStatus } from '@/lib/activity-status';
import type { ViewerInfo } from '@/lib/useViewer';
import { CLAIM_STATUS, EmptyNote, Ledger, Meter, Pill } from '@/app/components/manage/ui';
import { ClaimDetail, parsePhotos, type BudgetClub, type Claim, type ClubActivity } from '@/app/components/manage/claims';
import LeaderFrame from '../LeaderFrame';

export default function LeaderBudgetPage() {
  return <LeaderFrame>{(viewer) => <Expenses viewer={viewer} />}</LeaderFrame>;
}

interface EditorState { open: boolean; claim: Claim | null; prefill: ClubActivity | null; n: number }

function Expenses({ viewer }: { viewer: ViewerInfo }) {
  const { t, lang } = useI18n();
  const { message } = App.useApp();
  const thisYear = chinaYear();
  const [year, setYear] = useState(thisYear);
  const [pickedClub, setPickedClub] = useState<number | undefined>();
  const [editor, setEditor] = useState<EditorState>({ open: false, claim: null, prefill: null, n: 0 });

  const budgets = useFetch<BudgetClub[]>(`/api/budget/clubs?year=${year}`, (j) => (j as { clubs?: BudgetClub[] }).clubs ?? [], []);
  // Leaders see the clubs they run; admins can look at any club.
  const clubList = useMemo(() => {
    const mine = new Set(viewer.managedClubs.map((c) => c.id));
    return viewer.isAdmin ? budgets.data : budgets.data.filter((c) => mine.has(c.id));
  }, [budgets.data, viewer]);
  const clubId = pickedClub ?? clubList[0]?.id;
  const club = clubList.find((c) => c.id === clubId);

  const claims = useFetch<Claim[]>(clubId ? `/api/budget/claims?club_id=${clubId}&year=${year}` : null, (j) => (j as { claims?: Claim[] }).claims ?? [], []);
  const acts = useFetch<ClubActivity[]>(clubId ? `/api/activities?club_id=${clubId}&role=leader&raw=1` : null, (j) => (j as { activities?: ClubActivity[] }).activities ?? [], []);

  const pendingSum = claims.data.filter((c) => c.status === 'pending').reduce((s, c) => s + Number(c.total_cost), 0);
  const annual = Number(club?.annual_budget ?? 0);
  const used = Number(club?.used ?? 0);
  const remaining = annual - used;
  const low = annual > 0 && remaining / annual < 0.2;

  const claimedIds = new Set(claims.data.map((c) => c.activity_id).filter(Boolean));
  const unclaimed = acts.data
    .filter((a) => a.status === 'published' && getDisplayStatus(a).key === 'ended' && wall(a.start_time).y === year && !claimedIds.has(a.id))
    .sort((x, y) => new Date(y.start_time).getTime() - new Date(x.start_time).getTime());

  const refresh = () => { claims.reload(); budgets.reload(); };
  const openNew = (prefill: ClubActivity | null = null) => setEditor((e) => ({ open: true, claim: null, prefill, n: e.n + 1 }));

  const remove = async (id: number) => {
    const res = await fetch(`/api/budget/claims/${id}`, { method: 'DELETE' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(d.error || t('failed'));
    message.success(t('deleted'));
    refresh();
  };

  const years = [thisYear - 2, thisYear - 1, thisYear, thisYear + 1].map((y) => ({ value: y, label: t('yearN', { n: y }) }));

  if (!budgets.loading && clubList.length === 0) return <EmptyNote>{t('noClubsManaged')}</EmptyNote>;

  const columns: ColumnsType<Claim> = [
    {
      title: t('colActivity'), key: 'activity',
      render: (_, c) => (
        <div style={{ minWidth: 180 }}>
          {c.activity_id ? <Link href={`/activity/${c.activity_id}`} className="cell-title">{c.activity_title}</Link> : <span className="cell-title">{c.activity_title}</span>}
          <div className="cell-meta">{dateLong(c.activity_date, lang)}</div>
        </div>
      ),
    },
    { title: t('colOa'), dataIndex: 'oa_number', width: 150, render: (v: string | null) => <span className="num" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{v || '—'}</span> },
    { title: t('colAmount'), dataIndex: 'total_cost', width: 110, align: 'right', render: (v: number) => <span className="num" style={{ fontWeight: 600 }}>{money(v)}</span> },
    { title: t('colTurnout'), key: 'turnout', width: 120, render: (_, c) => <span className="num muted">{c.registered_count} / {c.actual_count}</span> },
    { title: t('status'), dataIndex: 'status', width: 100, render: (s: string) => <Pill tone={CLAIM_STATUS[s]?.tone}>{CLAIM_STATUS[s] ? t(CLAIM_STATUS[s].key) : s}</Pill> },
    {
      title: t('actions'), key: 'actions', width: 120,
      render: (_, c) => c.status !== 'pending' ? <span className="muted">—</span> : (
        <div className="row-actions">
          <button type="button" className="btn-link" onClick={() => setEditor((e) => ({ open: true, claim: c, prefill: null, n: e.n + 1 }))}>{t('edit')}</button>
          <Popconfirm title={t('confirmDeleteClaim')} okText={t('del')} cancelText={t('cancel')} okButtonProps={{ danger: true }} onConfirm={() => remove(c.id)}>
            <button type="button" className="btn-link btn-link-danger">{t('del')}</button>
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="mg-toolbar">
        {clubList.length > 1 && (
          <Select value={clubId} onChange={setPickedClub} style={{ width: 200 }} options={clubList.map((c) => ({ value: c.id, label: c.name }))} showSearch={{ optionFilterProp: 'label' }} aria-label={t('club')} />
        )}
        <Select value={year} onChange={setYear} style={{ width: 110 }} options={years} aria-label={t('year')} />
        <span className="grow" />
        <button type="button" className="btn btn-primary" onClick={() => openNew()} disabled={!clubId}>{t('newClaim')}</button>
      </div>

      <Ledger loading={budgets.loading} items={[
        { label: t('budgetAnnual'), value: money(annual) },
        { label: t('budgetApproved'), value: money(used) },
        { label: t('budgetPending'), value: money(pendingSum) },
        { label: t('budgetRemaining'), value: money(remaining), tone: low ? 'bad' : undefined },
      ]} />
      {annual > 0 ? (
        <div style={{ marginTop: 12 }}>
          <Meter value={used} extra={pendingSum} max={annual} height={8} tone={low ? 'bad' : 'ink'} />
          {low && <div className="warn" style={{ marginTop: 12 }}>{t('budgetLow')}</div>}
        </div>
      ) : !budgets.loading && <p className="muted" style={{ fontSize: 14, marginTop: 12 }}>{t('budgetNone')}</p>}

      {unclaimed.length > 0 && (
        <section className="mg-section">
          <div className="mg-section-head">
            <h2>{t('unclaimedTitle')}</h2>
            <span className="muted" style={{ fontSize: 13 }}>{t('unclaimedHelp')}</span>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, borderTop: '1px solid var(--ink)' }}>
            {unclaimed.slice(0, 6).map((a) => (
              <li key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 0', borderBottom: '1px solid var(--rule)' }}>
                <span className="num muted" style={{ width: 110, fontSize: 13, flex: 'none' }}>{dateLong(a.start_time, lang)}</span>
                <Link href={`/activity/${a.id}`} className="cell-title" style={{ flex: 1, minWidth: 0 }}>{(lang === 'en' && a.title_en) || a.title}</Link>
                <button type="button" className="btn-link" onClick={() => openNew(a)}>{t('fileClaim')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mg-section">
        <div className="mg-section-head"><h2>{t('claimsTitle')}</h2></div>
        <Table<Claim>
          className="mg-table"
          rowKey="id"
          loading={claims.loading}
          dataSource={claims.data}
          columns={columns}
          expandable={{ expandedRowRender: (c) => <ClaimDetail claim={c} /> }}
          locale={{ emptyText: <span className="muted">{t('noClaims')}</span> }}
          pagination={{ pageSize: 10, showTotal: (n) => t('totalN', { n }) }}
          scroll={{ x: 720 }}
        />
      </section>

      {clubId && (
        <ClaimEditor
          key={editor.n}
          open={editor.open}
          claim={editor.claim}
          prefill={editor.prefill}
          clubId={clubId}
          activities={acts.data}
          onClose={() => setEditor((e) => ({ ...e, open: false }))}
          onSaved={() => { setEditor((e) => ({ ...e, open: false })); refresh(); }}
        />
      )}
    </>
  );
}

interface ClaimValues {
  activity_id?: number; activity_title: string; activity_title_en?: string; activity_date: Dayjs; oa_number?: string; total_cost: number;
  registered_count?: number; actual_count?: number; cost_detail?: string;
}

function ClaimEditor({ open, claim, prefill, clubId, activities, onClose, onSaved }: {
  open: boolean; claim: Claim | null; prefill: ClubActivity | null; clubId: number; activities: ClubActivity[];
  onClose: () => void; onSaved: () => void;
}) {
  const { t, lang } = useI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm<ClaimValues>();
  const [saving, setSaving] = useState(false);
  const [files, setFiles] = useState<UploadFile[]>([]);
  // Editing loads the stored claim (?raw=1) so English readers don't overwrite the original title.
  const [raw, setRaw] = useState<Claim | null>(null);
  useEffect(() => {
    if (!claim) return;
    let cancelled = false;
    fetch(`/api/budget/claims/${claim.id}?raw=1`).then((r) => r.json()).then((d) => {
      if (cancelled || !d.claim) return;
      setRaw(d.claim);
      setFiles(parsePhotos(d.claim.photos ?? null).map((url, i) => ({ uid: `p${i}`, name: url.split('/').pop() || `photo-${i}`, status: 'done' as const, url })));
    }).catch(() => message.error(t('loadFailed')));
    return () => { cancelled = true; };
  }, [claim, message, t]);
  const initialValues = (c: Claim | null): Partial<ClaimValues> => c ? {
    activity_id: c.activity_id ?? undefined, activity_title: c.activity_title, activity_title_en: c.activity_title_en ?? undefined,
    activity_date: dayjs(c.activity_date), oa_number: c.oa_number ?? undefined, total_cost: Number(c.total_cost),
    registered_count: c.registered_count, actual_count: c.actual_count, cost_detail: c.cost_detail ?? undefined,
  } : prefill ? {
    activity_id: prefill.id, activity_title: prefill.title, activity_title_en: prefill.title_en ?? undefined,
    activity_date: dayjs(prefill.start_time), registered_count: prefill.registered_count,
  } : {};

  // Fill in the headcount that actually checked in.
  const fillAttendance = (activityId: number) => {
    fetch(`/api/activities/${activityId}/registrations`).then((r) => r.json()).then((d) => {
      const regs = (d.registrations || []) as { reg_status: string }[];
      form.setFieldValue('actual_count', regs.filter((r) => r.reg_status === 'attended').length);
    }).catch(() => {});
  };

  const pick = (id?: number) => {
    const a = activities.find((x) => x.id === id);
    if (!a) return;
    form.setFieldsValue({ activity_title: a.title, activity_title_en: a.title_en ?? undefined, activity_date: dayjs(a.start_time), registered_count: a.registered_count });
    fillAttendance(a.id);
  };

  const submit = async () => {
    let v: ClaimValues;
    try { v = await form.validateFields(); } catch { return; }
    setSaving(true);
    try {
      const photos = files.filter((f) => f.status === 'done').map((f) => f.url || (f.response as { url?: string } | undefined)?.url).filter(Boolean);
      const body = { ...v, club_id: clubId, activity_id: v.activity_id ?? null, activity_date: v.activity_date.format('YYYY-MM-DD'), photos: JSON.stringify(photos) };
      const res = await fetch(claim ? `/api/budget/claims/${claim.id}` : '/api/budget/claims', {
        method: claim ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(d.error || t('failed'));
      message.success(claim ? t('saved') : t('claimSubmitted'));
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const past = activities.filter((a) => a.status === 'published').sort((x, y) => new Date(y.start_time).getTime() - new Date(x.start_time).getTime());

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={560}
      title={claim ? t('editClaim') : t('newClaim')}
      afterOpenChange={(o) => { if (o && prefill && !claim) fillAttendance(prefill.id); }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={saving}>{saving ? t('loading') : claim ? t('saveChanges') : t('submitClaim')}</button>
        </div>
      }
    >
      {claim && !raw ? <div className="skel" style={{ height: 420 }} /> : <Form form={form} layout="vertical" requiredMark={false} initialValues={initialValues(raw)}>
        <Form.Item name="activity_title_en" hidden><Input /></Form.Item>
        <Form.Item name="activity_id" label={t('fLinkActivity')}>
          <Select allowClear placeholder={t('fLinkActivityPh')} onChange={pick} showSearch={{ optionFilterProp: 'label' }}
            options={past.map((a) => ({ value: a.id, label: `${(lang === 'en' && a.title_en) || a.title} · ${dateLong(a.start_time, lang)}` }))} />
        </Form.Item>
        <div className="form-grid">
          <Form.Item name="activity_title" label={t('fActivityTitle')} rules={[{ required: true, message: t('fTitleReq') }]}><Input /></Form.Item>
          <Form.Item name="activity_date" label={t('fActivityDate')} rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="total_cost" label={t('fAmount')} rules={[{ required: true, message: t('fAmountReq') }]}><InputNumber min={0} prefix="¥" style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="oa_number" label={t('fOa')}><Input /></Form.Item>
          <Form.Item name="registered_count" label={t('fRegistered')}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="actual_count" label={t('fActual')}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
        </div>
        <Form.Item name="cost_detail" label={t('fCostDetail')}><Input.TextArea rows={3} placeholder={t('fCostDetailPh')} /></Form.Item>
        <Form.Item label={t('fPhotos')}>
          <Upload action="/api/upload" name="file" listType="picture-card" accept="image/*" fileList={files} onChange={({ fileList }) => setFiles(fileList)}>
            {files.length >= 9 ? null : <span style={{ fontSize: 13 }}>{t('fUpload')}</span>}
          </Upload>
        </Form.Item>
      </Form>}
    </Drawer>
  );
}

'use client';

import React, { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { App, Form, Input, Modal, Popconfirm, Select, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { useViewer } from '@/lib/useViewer';
import { dateTimeShort, modeKey, shortDate, timeRange, weekday } from '@/lib/format';
import { downloadCsv, fileSafe, todayStr } from '@/app/lib/export';
import { Gate, Ledger, ManageHeader, Pill, REG_STATUS, RegPill, Segments, UserPicker } from '@/app/components/manage/ui';

interface Activity {
  id: number; title: string; location: string; start_time: string; end_time: string; capacity: number; registered_count: number;
  status: string; registration_mode: string; registration_deadline: string | null; club_id: number | null; club_name?: string | null;
  checkin_token: string | null; allow_transfer: number;
}
interface Reg { id: number; user_id: number; user_name: string; user_email: string | null; reg_status: string; created_at: string }

const EDITABLE = ['pending', 'success', 'failed', 'attended', 'absent'];
type Filter = 'all' | 'pending' | 'success' | 'attended' | 'absent' | 'failed' | 'transferred';

export default function RegistrationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const viewer = useViewer();
  return <Gate viewer={viewer} need="manager"><SignupList key={viewer.user?.id} id={id} /></Gate>;
}

function SignupList({ id }: { id: string }) {
  const { t, lang, city } = useI18n();
  const { message } = App.useApp();
  const act = useFetch<Activity | null>(`/api/activities/${id}`, (j) => (j as { activity?: Activity }).activity ?? null, null);
  const regs = useFetch<Reg[]>(`/api/activities/${id}/registrations`, (j) => (j as { registrations?: Reg[] }).registrations ?? [], []);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<React.Key[]>([]);
  const [busy, setBusy] = useState<number | 'bulk' | 'draw' | null>(null);
  const [proxyOpen, setProxyOpen] = useState(false);
  const [transferFrom, setTransferFrom] = useState<Reg | null>(null);
  const [qr, setQr] = useState('');
  const [proxyForm] = Form.useForm<{ email: string }>();
  const [transferForm] = Form.useForm<{ email: string }>();

  const a = act.data;
  const checkinUrl = a?.checkin_token && typeof window !== 'undefined'
    ? `${process.env.NEXT_PUBLIC_BASE_URL || window.location.origin}/checkin/${a.checkin_token}` : '';

  useEffect(() => {
    if (!checkinUrl) return;
    QRCode.toDataURL(checkinUrl, { width: 480, margin: 1, color: { dark: '#111111', light: '#FFFFFF' } }).then(setQr).catch(() => {});
  }, [checkinUrl]);

  const list = regs.data;
  const count = (s: string) => list.filter((r) => r.reg_status === s).length;
  const live = list.filter((r) => ['pending', 'success', 'attended'].includes(r.reg_status)).length;
  const pending = count('pending');
  const lottery = a?.registration_mode === 'lottery';

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return list.filter((r) => (filter === 'all' || r.reg_status === filter)
      && (!needle || r.user_name.toLowerCase().includes(needle) || (r.user_email ?? '').toLowerCase().includes(needle)));
  }, [list, filter, q]);

  const refresh = () => { regs.reload(); act.reload(); };

  const setStatus = async (regId: number, status: string) => {
    setBusy(regId);
    try {
      const res = await fetch(`/api/activities/${id}/registrations/${regId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reg_status: status }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(d.error || t('failed'));
      message.success(t('statusUpdated'));
      refresh();
    } finally { setBusy(null); }
  };

  const bulk = async (status: string) => {
    setBusy('bulk');
    let ok = 0;
    try {
      for (const key of selected) {
        const r = list.find((x) => x.id === key);
        if (!r || !EDITABLE.includes(r.reg_status) || r.reg_status === status) continue;
        const res = await fetch(`/api/activities/${id}/registrations/${r.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reg_status: status }) });
        if (res.ok) ok++;
      }
      message.success(t('bulkDone', { n: ok }));
      setSelected([]);
      refresh();
    } finally { setBusy(null); }
  };

  const draw = async () => {
    setBusy('draw');
    try {
      const res = await fetch(`/api/activities/${id}/lottery`, { method: 'POST' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(d.error || t('failed'));
      message.success(t('drawDone', { won: d.won, lost: d.lost }));
      refresh();
    } finally { setBusy(null); }
  };

  const proxy = async ({ email }: { email: string }) => {
    const res = await fetch(`/api/activities/${id}/proxy-register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target_email: email }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(d.error || t('failed'));
    message.success(t('addPersonDone', { name: d.user_name }));
    setProxyOpen(false);
    proxyForm.resetFields();
    refresh();
  };

  const transfer = async ({ email }: { email: string }) => {
    if (!transferFrom) return;
    const res = await fetch(`/api/activities/${id}/transfer`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from_user_id: transferFrom.user_id, to_email: email, bypass_transfer_check: true }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(d.error || t('failed'));
    message.success(t('msgTransferred', { name: d.to_user_name }));
    setTransferFrom(null);
    transferForm.resetFields();
    refresh();
  };

  const exportCsv = () => {
    if (!a) return;
    const rows = [[t('colNo'), t('name'), t('email'), t('colSignedUpAt'), t('status')]];
    list.forEach((r, i) => rows.push([String(i + 1), r.user_name, r.user_email ?? '', dateTimeShort(r.created_at, lang), REG_STATUS[r.reg_status] ? t(REG_STATUS[r.reg_status].key) : r.reg_status]));
    downloadCsv(`${fileSafe(a.title)}_${lang === 'zh' ? '报名表' : 'sign-ups'}_${todayStr()}.csv`, rows);
  };

  const rotateCode = async () => {
    const res = await fetch(`/api/activities/${id}/checkin-token`, { method: 'POST' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(d.error || t('failed'));
    message.success(t('newCheckinLinkDone'));
    act.reload();
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(checkinUrl); message.success(t('linkCopied')); } catch { message.error(t('failed')); }
  };

  if (act.error || regs.error) {
    return (
      <div className="wrap" style={{ paddingTop: 48, maxWidth: 640 }}>
        <p style={{ fontSize: 18, margin: '0 0 20px' }}>{act.error ? t('notFound') : t('noAccessList')}</p>
        <Link href={`/activity/${id}`} className="btn">{t('backToActivity')}</Link>
      </div>
    );
  }

  const columns: ColumnsType<Reg> = [
    { title: t('colNo'), key: 'n', width: 56, render: (_, __, i) => <span className="num muted">{i + 1}</span> },
    {
      title: t('colPerson'), key: 'person',
      render: (_, r) => <div style={{ minWidth: 160 }}><div className="cell-title">{r.user_name}</div><div className="cell-meta">{r.user_email ?? ''}</div></div>,
    },
    { title: t('colSignedUpAt'), dataIndex: 'created_at', width: 140, render: (v: string) => <span className="num" style={{ fontSize: 13 }}>{dateTimeShort(v, lang)}</span> },
    {
      title: t('status'), key: 'status', width: 170,
      render: (_, r) => EDITABLE.includes(r.reg_status) ? (
        <Select size="small" value={r.reg_status} style={{ width: 140 }} loading={busy === r.id} disabled={busy !== null}
          onChange={(v) => setStatus(r.id, v)} aria-label={`${t('status')} · ${r.user_name}`}
          options={EDITABLE.map((s) => ({ value: s, label: t(REG_STATUS[s].key) }))} />
      ) : <RegPill status={r.reg_status} />,
    },
    {
      title: t('actions'), key: 'act', width: 90,
      render: (_, r) => r.reg_status === 'success' || r.reg_status === 'pending'
        ? <button type="button" className="btn-link" onClick={() => setTransferFrom(r)}>{t('transferSpot')}</button> : null,
    },
  ];

  const filters: { value: Filter; label: string; count?: number }[] = [
    { value: 'all', label: t('segAll'), count: list.length },
    { value: 'pending', label: t('rsPending'), count: count('pending') },
    { value: 'success', label: t('rsSuccess'), count: count('success') },
    { value: 'attended', label: t('rsAttended'), count: count('attended') },
    { value: 'absent', label: t('rsAbsent'), count: count('absent') },
    ...(count('failed') ? [{ value: 'failed' as Filter, label: t('rsFailed'), count: count('failed') }] : []),
    ...(count('transferred') ? [{ value: 'transferred' as Filter, label: t('rsTransferred'), count: count('transferred') }] : []),
  ];

  return (
    <div className="wrap">
      <style>{`
        .sl { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 40px; align-items: start; }
        .sl-side { position: sticky; top: 88px; border: 1px solid var(--ink); }
        .sl-side h2 { margin: 0; padding: 10px 16px; font-size: 13px; font-weight: 600; background: var(--ink); color: #FFFFFF; }
        @media (max-width: 960px) { .sl { grid-template-columns: 1fr; } .sl-side { position: static; max-width: 420px; } }
      `}</style>
      <div style={{ paddingTop: 24 }}>
        <Link href={`/activity/${id}`} className="muted" style={{ fontSize: 14, textDecoration: 'none' }}>{t('backToActivity')}</Link>
      </div>
      <ManageHeader
        title={a?.title ?? ' '}
        sub={a ? (
          <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center' }}>
            <span className="num">{weekday(new Date(a.start_time), lang)} {shortDate(new Date(a.start_time), lang)} · {timeRange(a.start_time, a.end_time, lang)}</span>
            <span>{[a.club_name, city(a.location)].filter(Boolean).join(' · ')}</span>
            <Pill tone={lottery ? 'ink' : 'line'}>{t(modeKey(a))}</Pill>
            {lottery && a.registration_deadline ? <span>{t('drawDeadline', { date: dateTimeShort(a.registration_deadline, lang) })}</span> : null}
          </span>
        ) : null}
        actions={a && (
          <>
            <button type="button" className="btn" onClick={exportCsv}>{t('exportCsv')}</button>
            <button type="button" className="btn" onClick={() => setProxyOpen(true)}>{t('addPerson')}</button>
            {lottery && pending > 0 && (
              <Popconfirm title={t('runDrawConfirm', { n: pending, k: a.capacity || pending })} okText={t('runDraw')} cancelText={t('cancel')} onConfirm={draw}>
                <button type="button" className="btn btn-primary" disabled={busy === 'draw'}>{t('runDraw')}</button>
              </Popconfirm>
            )}
          </>
        )}
      />

      <div className="mg-body">
        <Ledger loading={regs.loading} items={[
          { label: t('lgSignedUp'), value: live },
          { label: t('lgConfirmed'), value: count('success') },
          { label: t('lgCheckedIn'), value: count('attended') },
          { label: t('lgNoShows'), value: count('absent'), tone: count('absent') ? 'bad' : undefined },
          { label: t('lgSpots'), value: a ? (a.capacity > 0 ? a.capacity : t('unlimited')) : '—' },
        ]} />

        <div className="sl" style={{ marginTop: 28 }}>
          <div style={{ minWidth: 0 }}>
            <div className="mg-toolbar">
              <Segments<Filter> label={t('status')} value={filter} onChange={(v) => { setFilter(v); setSelected([]); }} items={filters} />
            </div>
            <div className="mg-toolbar">
              <Input.Search allowClear placeholder={t('searchPeople')} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
            </div>
            <Table<Reg>
              className="mg-table"
              rowKey="id"
              size="middle"
              loading={regs.loading}
              dataSource={shown}
              columns={columns}
              rowSelection={{ selectedRowKeys: selected, onChange: setSelected, getCheckboxProps: (r) => ({ disabled: !EDITABLE.includes(r.reg_status) }) }}
              locale={{ emptyText: <span className="muted">{list.length === 0 ? t('noSignupsYet') : t('noSignupsMatch')}</span> }}
              pagination={{ defaultPageSize: 50, showSizeChanger: true, pageSizeOptions: [20, 50, 100], showTotal: (n) => t('totalN', { n }) }}
              scroll={{ x: 640 }}
            />
            {selected.length > 0 && (
              <div className="bulkbar" role="region" aria-label={t('nSelected', { n: selected.length })}>
                <span style={{ fontWeight: 600, fontSize: 14 }}>{t('nSelected', { n: selected.length })}</span>
                <span style={{ flex: 1 }} />
                <button type="button" className="btn" disabled={busy === 'bulk'} onClick={() => bulk('attended')}>{t('markCheckedIn')}</button>
                <button type="button" className="btn" disabled={busy === 'bulk'} onClick={() => bulk('absent')}>{t('markNoShow')}</button>
                <button type="button" className="btn" disabled={busy === 'bulk'} onClick={() => bulk('success')}>{t('markConfirmed')}</button>
                <button type="button" className="btn" onClick={() => setSelected([])}>{t('clear')}</button>
              </div>
            )}
          </div>

          <aside className="sl-side" id="checkin" aria-labelledby="checkin-h">
            <h2 id="checkin-h">{t('checkinQr')}</h2>
            <div style={{ padding: 16 }}>
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt={t('checkinQr')} style={{ width: '100%', maxWidth: 240, display: 'block', margin: '0 auto', imageRendering: 'pixelated' }} />
              ) : <div className="skel" style={{ width: '100%', aspectRatio: '1' }} />}
              <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, margin: '12px 0 8px' }}>{t('checkinHelp')}</p>
              <p style={{ fontSize: 12, lineHeight: 1.5, margin: '0 0 12px', color: 'var(--ink)' }}>{t('checkinPrivate')}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {qr && <a className="btn btn-sm" href={qr} download={`${fileSafe(a?.title ?? 'checkin')}-checkin.png`}>{t('downloadQr')}</a>}
                {checkinUrl && <button type="button" className="btn btn-sm" onClick={copyLink}>{t('copyLink')}</button>}
                <Popconfirm title={t('newCheckinLinkConfirm')} okText={t('newCheckinLink')} cancelText={t('cancel')} onConfirm={rotateCode}>
                  <button type="button" className="btn-link">{t('newCheckinLink')}</button>
                </Popconfirm>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <Modal title={t('addPerson')} open={proxyOpen} onCancel={() => { setProxyOpen(false); proxyForm.resetFields(); }} footer={null} destroyOnHidden>
        <p className="muted" style={{ margin: '0 0 16px' }}>{t('addPersonHelp')}</p>
        <Form form={proxyForm} layout="vertical" onFinish={proxy} requiredMark={false}>
          <Form.Item name="email" label={t('colPerson')} rules={[{ required: true, message: t('pickPersonRequired') }]}>
            <UserPicker />
          </Form.Item>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn-primary">{t('addPerson')}</button>
            <button type="button" className="btn" onClick={() => { setProxyOpen(false); proxyForm.resetFields(); }}>{t('cancel')}</button>
          </div>
        </Form>
      </Modal>

      <Modal title={t('transferSpot')} open={!!transferFrom} onCancel={() => { setTransferFrom(null); transferForm.resetFields(); }} footer={null} destroyOnHidden>
        <p className="muted" style={{ margin: '0 0 16px' }}>{t('transferForHelp')}</p>
        <Form form={transferForm} layout="vertical" onFinish={transfer} requiredMark={false}>
          <Form.Item name="email" label={t('transferFor', { name: transferFrom?.user_name ?? '' })} rules={[{ required: true, message: t('pickPersonRequired') }]}>
            <UserPicker />
          </Form.Item>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn-primary">{t('transferConfirm')}</button>
            <button type="button" className="btn" onClick={() => { setTransferFrom(null); transferForm.resetFields(); }}>{t('cancel')}</button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}

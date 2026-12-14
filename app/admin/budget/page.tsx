'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { App, Drawer, InputNumber, Popover, Select, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { dateLong, money } from '@/lib/format';
import { chinaYear } from '@/lib/tz';
import { CLAIM_STATUS, Ledger, Meter, Pill } from '@/app/components/manage/ui';
import { ClaimDetail, type BudgetClub, type Claim } from '@/app/components/manage/claims';

export default function AdminBudgets() {
  const { t, lang, cat } = useI18n();
  const { message } = App.useApp();
  const thisYear = chinaYear();
  const [year, setYear] = useState(thisYear);
  const [drawerClub, setDrawerClub] = useState<BudgetClub | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const clubs = useFetch<BudgetClub[]>(`/api/budget/clubs?year=${year}`, (j) => (j as { clubs?: BudgetClub[] }).clubs ?? [], []);
  const claims = useFetch<Claim[]>(`/api/budget/claims?year=${year}`, (j) => (j as { claims?: Claim[] }).claims ?? [], []);

  const total = clubs.data.reduce((n, c) => n + Number(c.annual_budget), 0);
  const used = clubs.data.reduce((n, c) => n + Number(c.used), 0);
  const queue = claims.data.filter((c) => c.status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at));
  const inReview = queue.reduce((n, c) => n + Number(c.total_cost), 0);

  const refresh = () => { clubs.reload(); claims.reload(); };

  const review = async (c: Claim, status: string) => {
    setBusy(c.id);
    try {
      const res = await fetch(`/api/budget/claims/${c.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(d.error || t('failed'));
      message.success(status === 'approved' ? t('approved') : status === 'rejected' ? t('rejected') : t('statusUpdated'));
      refresh();
    } finally { setBusy(null); }
  };

  const setBudget = async (c: BudgetClub, amount: number) => {
    const res = await fetch(`/api/budget/clubs/${c.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ annual_budget: amount, year }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(d.error || t('failed'));
    message.success(t('budgetSaved'));
    clubs.reload();
  };

  const years = [thisYear - 2, thisYear - 1, thisYear, thisYear + 1].map((y) => ({ value: y, label: t('yearN', { n: y }) }));

  const queueCols: ColumnsType<Claim> = [
    {
      title: t('colActivity'), key: 'a',
      render: (_, c) => (
        <div style={{ minWidth: 180 }}>
          {c.activity_id ? <Link href={`/activity/${c.activity_id}`} className="cell-title">{c.activity_title}</Link> : <span className="cell-title">{c.activity_title}</span>}
          <div className="cell-meta">{[c.club_name, dateLong(c.activity_date, lang), c.oa_number].filter(Boolean).join(' · ')}</div>
        </div>
      ),
    },
    { title: t('colTurnout'), key: 'turn', width: 110, render: (_, c) => <span className="num muted">{c.registered_count} / {c.actual_count}</span> },
    { title: t('colAmount'), dataIndex: 'total_cost', width: 110, align: 'right', render: (v: number) => <span className="num" style={{ fontWeight: 600 }}>{money(v)}</span> },
    {
      title: t('actions'), key: 'act', width: 150,
      render: (_, c) => (
        <div className="row-actions">
          <button type="button" className="btn btn-sm btn-primary" disabled={busy === c.id} onClick={() => review(c, 'approved')}>{t('approve')}</button>
          <button type="button" className="btn-link btn-link-danger" disabled={busy === c.id} onClick={() => review(c, 'rejected')}>{t('reject')}</button>
        </div>
      ),
    },
  ];

  const clubCols: ColumnsType<BudgetClub> = [
    { title: t('club'), dataIndex: 'name', render: (v: string, c) => <div style={{ minWidth: 140 }}><div className="cell-title">{v}</div><div className="cell-meta">{cat(c.category)}</div></div> },
    {
      title: t('budgetAnnual'), dataIndex: 'annual_budget', width: 170, align: 'right', sorter: (a, b) => Number(a.annual_budget) - Number(b.annual_budget),
      render: (v: number, c) => (
        <span style={{ display: 'inline-flex', gap: 10, alignItems: 'baseline' }}>
          <span className="num">{Number(v) ? money(v) : '—'}</span>
          <BudgetPopover club={c} year={year} onSave={(n) => setBudget(c, n)} />
        </span>
      ),
    },
    {
      title: t('colUsed'), key: 'used', width: 220, sorter: (a, b) => Number(a.used) - Number(b.used),
      render: (_, c) => {
        const ratio = Number(c.annual_budget) > 0 ? Number(c.used) / Number(c.annual_budget) : 0;
        return (
          <div>
            <div className="num" style={{ fontSize: 13, marginBottom: 6 }}>{money(c.used)}{Number(c.annual_budget) > 0 && <span className="muted"> · {Math.round(ratio * 100)}%</span>}</div>
            {Number(c.annual_budget) > 0 && <Meter value={Number(c.used)} max={Number(c.annual_budget)} height={4} tone={ratio > 0.8 ? 'bad' : 'ink'} />}
          </div>
        );
      },
    },
    { title: t('budgetRemaining'), dataIndex: 'remaining', width: 120, align: 'right', render: (v: number) => <span className="num" style={{ color: Number(v) < 0 ? 'var(--bad)' : undefined }}>{money(v)}</span> },
    { title: t('colPendingN'), dataIndex: 'pending_count', width: 90, align: 'right', render: (v: number) => v ? <Pill tone="warn">{v}</Pill> : <span className="muted">—</span> },
    { title: t('actions'), key: 'act', width: 100, render: (_, c) => <button type="button" className="btn-link" onClick={() => setDrawerClub(c)}>{t('viewClaims')}</button> },
  ];

  const drawerClaims = drawerClub ? claims.data.filter((c) => c.club_id === drawerClub.id) : [];

  return (
    <>
      <div className="mg-toolbar">
        <Select value={year} onChange={setYear} style={{ width: 110 }} options={years} aria-label={t('year')} />
      </div>

      <Ledger loading={clubs.loading} items={[
        { label: t('lgTotalBudget'), value: money(total) },
        { label: t('budgetApproved'), value: money(used) },
        { label: t('budgetPending'), value: money(inReview), note: queue.length ? t('totalN', { n: queue.length }) : undefined },
        { label: t('budgetRemaining'), value: money(total - used), tone: total > 0 && (total - used) / total < 0.2 ? 'bad' : undefined },
      ]} />
      {total > 0 && <div style={{ marginTop: 12 }}><Meter value={used} extra={inReview} max={total} height={8} /></div>}

      <section className="mg-section">
        <div className="mg-section-head"><h2>{t('reviewQueue')}</h2>{queue.length > 0 && <span className="chip-count">{queue.length}</span>}</div>
        {!claims.loading && queue.length === 0 ? <p className="muted" style={{ fontSize: 14 }}>{t('reviewEmpty')}</p> : (
          <Table<Claim> className="mg-table" rowKey="id" size="middle" loading={claims.loading} dataSource={queue} columns={queueCols}
            expandable={{ expandedRowRender: (c) => <ClaimDetail claim={c} /> }} pagination={queue.length > 10 ? { pageSize: 10 } : false} scroll={{ x: 640 }} />
        )}
      </section>

      <section className="mg-section">
        <div className="mg-section-head"><h2>{t('clubsTitle2')}</h2></div>
        <Table<BudgetClub> className="mg-table" rowKey="id" size="middle" loading={clubs.loading} dataSource={clubs.data} columns={clubCols}
          pagination={false} scroll={{ x: 800 }} locale={{ emptyText: <span className="muted">{t('noData')}</span> }} />
      </section>

      <Drawer open={!!drawerClub} onClose={() => setDrawerClub(null)} size={720} title={drawerClub ? `${t('claimsFor', { name: drawerClub.name })} · ${year}` : ''}>
        <Table<Claim>
          className="mg-table"
          rowKey="id"
          size="small"
          dataSource={drawerClaims}
          expandable={{ expandedRowRender: (c) => <ClaimDetail claim={c} /> }}
          locale={{ emptyText: <span className="muted">{t('noClaims')}</span> }}
          pagination={{ pageSize: 20 }}
          columns={[
            { title: t('colActivity'), key: 'a', render: (_, c) => <div><div className="cell-title">{c.activity_title}</div><div className="cell-meta">{[dateLong(c.activity_date, lang), c.oa_number].filter(Boolean).join(' · ')}</div></div> },
            { title: t('colAmount'), dataIndex: 'total_cost', width: 100, align: 'right', render: (v: number) => <span className="num">{money(v)}</span> },
            {
              title: t('status'), dataIndex: 'status', width: 130,
              render: (s: string, c) => (
                <Select size="small" value={s} style={{ width: 110 }} disabled={busy === c.id} onChange={(v) => review(c, v)} aria-label={t('status')}
                  options={Object.entries(CLAIM_STATUS).map(([k, v]) => ({ value: k, label: t(v.key) }))} />
              ),
            },
          ]}
        />
      </Drawer>
    </>
  );
}

function BudgetPopover({ club, year, onSave }: { club: BudgetClub; year: number; onSave: (n: number) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<number | null>(Number(club.annual_budget) || null);
  return (
    <Popover
      open={open}
      onOpenChange={(o) => { setOpen(o); if (o) setValue(Number(club.annual_budget) || null); }}
      trigger="click"
      title={t('budgetFor', { name: club.name, year })}
      content={
        <form onSubmit={(e) => { e.preventDefault(); if (value != null) { onSave(value); setOpen(false); } }} style={{ display: 'flex', gap: 8 }}>
          <InputNumber autoFocus min={0} step={1000} prefix="¥" value={value} onChange={setValue} style={{ width: 160 }} aria-label={t('budgetAnnual')} />
          <button type="submit" className="btn btn-sm btn-primary" disabled={value == null}>{t('save')}</button>
        </form>
      }
    >
      <button type="button" className="btn-link">{t('edit')}</button>
    </Popover>
  );
}

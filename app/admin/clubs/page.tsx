'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { App, Drawer, Form, Input, Popconfirm, Select, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { dateLong, splitList } from '@/lib/format';
import { Ledger, Pill, Segments, UserPicker } from '@/app/components/manage/ui';
import { CATEGORIES, CITIES } from '@/app/leader/ActivityEditor';

interface Club {
  id: number; name: string; location: string; category: string; description: string | null; leader_name: string | null;
  co_leader_names: string | null; leader_emails: string | null; co_leader_emails: string | null; status: string;
  member_count: number; created_at: string;
  name_en?: string | null; description_en?: string | null; leader_name_en?: string | null; co_leader_names_en?: string | null;
}

type StatusFilter = 'all' | 'active' | 'disabled';

export default function AdminClubs() {
  const { t, lang, cat, city } = useI18n();
  const { message } = App.useApp();
  const list = useFetch<Club[]>('/api/clubs?include_disabled=1', (j) => (j as { clubs?: Club[] }).clubs ?? [], []);
  const [q, setQ] = useState('');
  const [cityF, setCityF] = useState<string | undefined>();
  const [catF, setCatF] = useState<string | undefined>();
  const [statusF, setStatusF] = useState<StatusFilter>('active');
  const [editor, setEditor] = useState<{ open: boolean; club: Club | null; n: number }>({ open: false, club: null, n: 0 });

  const clubs = list.data;
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return clubs.filter((c) => (statusF === 'all' || c.status === statusF)
      && (!cityF || splitList(c.location).includes(cityF))
      && (!catF || c.category === catF)
      && (!needle || [c.name, c.leader_name, c.co_leader_names, c.leader_emails, c.co_leader_emails].some((x) => (x ?? '').toLowerCase().includes(needle))));
  }, [clubs, q, cityF, catF, statusF]);

  const active = clubs.filter((c) => c.status === 'active');
  const cityCount = new Set(active.flatMap((c) => splitList(c.location))).size;
  const catCount = new Set(active.map((c) => c.category).filter(Boolean)).size;

  const toggle = async (c: Club) => {
    const next = c.status === 'active' ? 'disabled' : 'active';
    const res = await fetch(`/api/clubs/${c.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: next }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(d.error || t('failed'));
    message.success(next === 'active' ? t('clubEnabledMsg', { name: c.name }) : t('clubDisabledMsg', { name: c.name }));
    list.reload();
  };

  const columns: ColumnsType<Club> = [
    {
      title: t('club'), key: 'name',
      render: (_, c) => (
        <div style={{ minWidth: 180 }}>
          <Link href={`/clubs/${c.id}`} className="cell-title">{c.name}</Link>
          <div className="cell-meta">{[cat(c.category), splitList(c.location).map(city).join(' / ')].filter(Boolean).join(' · ')}</div>
        </div>
      ),
    },
    {
      title: t('colLeaders'), key: 'leaders', width: 200,
      render: (_, c) => {
        const co = splitList(c.co_leader_names);
        return (
          <div>
            <div style={{ fontSize: 14 }}>{c.leader_name || '—'}{co.length ? <span className="muted"> · {lang === 'zh' ? co.join('、') : co.join(', ')}</span> : null}</div>
            <div className="cell-meta">{splitList(c.leader_emails).join(', ')}</div>
          </div>
        );
      },
    },
    { title: t('colMembers'), dataIndex: 'member_count', width: 90, align: 'right', sorter: (a, b) => a.member_count - b.member_count, render: (v: number) => <span className="num">{v}</span> },
    { title: t('colCreated'), dataIndex: 'created_at', width: 130, sorter: (a, b) => a.created_at.localeCompare(b.created_at), render: (v: string) => <span className="num muted" style={{ fontSize: 13 }}>{dateLong(v, lang)}</span> },
    { title: t('status'), dataIndex: 'status', width: 100, render: (s: string) => <Pill tone={s === 'active' ? 'ok' : 'muted'}>{s === 'active' ? t('clubActive') : t('clubDisabled')}</Pill> },
    {
      title: t('actions'), key: 'act', width: 130,
      render: (_, c) => (
        <div className="row-actions">
          <button type="button" className="btn-link" onClick={() => setEditor((e) => ({ open: true, club: c, n: e.n + 1 }))}>{t('edit')}</button>
          <Popconfirm title={c.status === 'active' ? t('confirmDisable', { name: c.name }) : t('confirmEnable', { name: c.name })}
            okText={c.status === 'active' ? t('disable') : t('enable')} cancelText={t('cancel')} okButtonProps={{ danger: c.status === 'active' }} onConfirm={() => toggle(c)}>
            <button type="button" className={c.status === 'active' ? 'btn-link btn-link-danger' : 'btn-link'}>{c.status === 'active' ? t('disable') : t('enable')}</button>
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <>
      <Ledger loading={list.loading} items={[
        { label: t('lgClubs'), value: clubs.length },
        { label: t('lgActive'), value: active.length },
        { label: t('lgCities'), value: cityCount },
        { label: t('lgCategories'), value: catCount },
      ]} />

      <div className="mg-toolbar" style={{ marginTop: 28 }}>
        <Segments<StatusFilter> label={t('status')} value={statusF} onChange={setStatusF} items={[
          { value: 'active', label: t('clubActive'), count: active.length },
          { value: 'disabled', label: t('clubDisabled'), count: clubs.length - active.length },
          { value: 'all', label: t('segAll'), count: clubs.length },
        ]} />
        <span className="grow" />
        <button type="button" className="btn btn-primary" onClick={() => setEditor((e) => ({ open: true, club: null, n: e.n + 1 }))}>{t('newClub')}</button>
      </div>
      <div className="mg-toolbar">
        <Input.Search allowClear placeholder={t('searchClubs')} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 240 }} />
        <Select allowClear placeholder={t('allCitiesShort')} value={cityF} onChange={setCityF} style={{ width: 130 }} options={CITIES.map((c) => ({ value: c, label: city(c) }))} />
        <Select allowClear placeholder={t('category')} value={catF} onChange={setCatF} style={{ width: 130 }} options={CATEGORIES.map((c) => ({ value: c, label: cat(c) }))} />
      </div>

      <Table<Club>
        className="mg-table"
        rowKey="id"
        size="middle"
        loading={list.loading}
        dataSource={shown}
        columns={columns}
        rowClassName={(c) => (c.status === 'active' ? '' : 'row-off')}
        locale={{ emptyText: <span className="muted">{t('noClubsMatch')}</span> }}
        pagination={{ defaultPageSize: 20, showTotal: (n) => t('totalN', { n }) }}
        scroll={{ x: 820 }}
      />

      <ClubEditor key={editor.n} open={editor.open} club={editor.club}
        onClose={() => setEditor((e) => ({ ...e, open: false }))}
        onSaved={() => { setEditor((e) => ({ ...e, open: false })); list.reload(); }} />
    </>
  );
}

interface ClubValues {
  name: string; location: string[]; category: string; description?: string; leader_name?: string;
  leader_emails?: string[]; co_leader_emails?: string[]; co_leader_names?: string;
  name_en?: string; description_en?: string; leader_name_en?: string;
}

function ClubEditor({ open, club, onClose, onSaved }: { open: boolean; club: Club | null; onClose: () => void; onSaved: () => void }) {
  const { t, cat, city } = useI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm<ClubValues>();
  const [saving, setSaving] = useState(false);
  // Edit the stored text (?raw=1), not the English the table shows to English readers.
  const [raw, setRaw] = useState<Club | null>(null);
  useEffect(() => {
    if (!club) return;
    let cancelled = false;
    fetch(`/api/clubs/${club.id}?raw=1`).then((r) => r.json()).then((d) => { if (!cancelled && d.club) setRaw(d.club); })
      .catch(() => message.error(t('loadFailed')));
    return () => { cancelled = true; };
  }, [club, message, t]);
  const initialValues = (c: Club | null): Partial<ClubValues> => c ? {
    name: c.name, location: splitList(c.location), category: c.category, description: c.description ?? '',
    leader_name: c.leader_name ?? '', leader_emails: splitList(c.leader_emails), co_leader_emails: splitList(c.co_leader_emails),
    co_leader_names: c.co_leader_names ?? '',
    name_en: c.name_en ?? '', description_en: c.description_en ?? '', leader_name_en: c.leader_name_en ?? '',
  } : { location: [], leader_emails: [], co_leader_emails: [] };

  const submit = async () => {
    let v: ClubValues;
    try { v = await form.validateFields(); } catch { return; }
    setSaving(true);
    try {
      const body = {
        name: v.name, location: v.location.join(','), category: v.category, description: v.description ?? '',
        leader_name: v.leader_name ?? '', co_leader_names: v.co_leader_names ?? '',
        leader_emails: (v.leader_emails ?? []).join(','), co_leader_emails: (v.co_leader_emails ?? []).join(','),
        name_en: v.name_en ?? '', description_en: v.description_en ?? '', leader_name_en: v.leader_name_en ?? '',
      };
      const res = await fetch(club ? `/api/clubs/${club.id}` : '/api/clubs', { method: club ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(d.error || t('failed'));
      message.success(club ? t('saved') : t('created'));
      onSaved();
    } finally { setSaving(false); }
  };

  return (
    <Drawer open={open} onClose={onClose} size={560} title={club ? t('editClubTitle') : t('newClub')}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={saving}>{saving ? t('loading') : club ? t('saveChanges') : t('newClub')}</button>
        </div>
      }>
      {club && !raw ? <div className="skel" style={{ height: 420 }} /> : <Form form={form} layout="vertical" requiredMark={false} initialValues={initialValues(raw)}>
        <Form.Item name="name" label={t('fClubName')} rules={[{ required: true, message: t('fClubNameReq') }]}><Input maxLength={40} /></Form.Item>
        <div className="form-grid">
          <Form.Item name="location" label={t('fCities')} rules={[{ required: true, type: 'array', min: 1, message: t('fCitiesReq') }]}>
            <Select mode="tags" placeholder={t('fCitiesPh')} options={CITIES.map((c) => ({ value: c, label: city(c) }))} />
          </Form.Item>
          <Form.Item name="category" label={t('category')} rules={[{ required: true, message: t('fCategoryReq') }]}>
            <Select options={CATEGORIES.map((c) => ({ value: c, label: cat(c) }))} />
          </Form.Item>
        </div>
        <Form.Item name="description" label={t('fClubDesc')}><Input.TextArea rows={2} maxLength={140} showCount /></Form.Item>
        <section className="form-sec">
          <h3>{t('colLeaders')}</h3>
          <div className="form-grid">
            <Form.Item name="leader_name" label={t('fLeaderNick')}><Input /></Form.Item>
            <Form.Item name="co_leader_names" label={t('fCoLeaderNames')}><Input placeholder={t('fCoLeaderNamesPh')} /></Form.Item>
          </div>
          <Form.Item name="leader_emails" label={t('fLeaderEmail')} extra={t('fLeaderEmailHelp')}><UserPicker multiple /></Form.Item>
          <Form.Item name="co_leader_emails" label={t('fCoLeaders')}><UserPicker multiple /></Form.Item>
        </section>
        <section className="form-sec">
          <h3>{t('secEnglish')}</h3>
          <p className="form-note">{t('secEnglishHelp')}</p>
          <Form.Item name="name_en" label={t('fClubNameEn')}><Input maxLength={60} /></Form.Item>
          <Form.Item name="description_en" label={t('fClubDescEn')}><Input.TextArea rows={2} maxLength={200} /></Form.Item>
          <Form.Item name="leader_name_en" label={t('fLeaderNickEn')}><Input /></Form.Item>
        </section>
      </Form>}
    </Drawer>
  );
}

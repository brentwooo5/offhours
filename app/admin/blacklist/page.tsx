'use client';

import React, { useMemo, useState } from 'react';
import { App, Form, Input, Modal, Popconfirm, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { dateTimeShort } from '@/lib/format';
import { EmptyNote, Pill, UserPicker } from '@/app/components/manage/ui';

interface Entry { id: number; user_id: number; name: string; email: string | null; reason: string | null; created_at: string }

export default function AdminBlacklist() {
  const { t, lang } = useI18n();
  const { message } = App.useApp();
  const list = useFetch<Entry[]>('/api/admin/blacklist', (j) => (j as { blacklist?: Entry[] }).blacklist ?? [], []);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<{ email: string; reason?: string }>();

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return list.data.filter((e) => !needle || e.name.toLowerCase().includes(needle) || (e.email ?? '').toLowerCase().includes(needle));
  }, [list.data, q]);

  const close = () => { setOpen(false); form.resetFields(); };

  const add = async (v: { email: string; reason?: string }) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/blacklist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: v.email, reason: v.reason?.trim() || 'manual' }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(d.error || t('failed'));
      message.success(t('added'));
      close();
      list.reload();
    } finally { setSaving(false); }
  };

  const remove = async (e: Entry) => {
    const res = await fetch(`/api/admin/blacklist/${e.user_id}`, { method: 'DELETE' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(d.error || t('failed'));
    message.success(t('removed'));
    list.reload();
  };

  const reason = (r: string | null) => r === 'auto' ? <Pill tone="bad">{t('reasonAuto')}</Pill>
    : !r || r === 'manual' ? <Pill tone="line">{t('reasonManual')}</Pill>
    : <span style={{ fontSize: 14 }}>{r}</span>;

  const columns: ColumnsType<Entry> = [
    { title: t('colPerson'), key: 'p', render: (_, e) => <div style={{ minWidth: 160 }}><div className="cell-title">{e.name}</div><div className="cell-meta">{e.email ?? ''}</div></div> },
    { title: t('colReason'), dataIndex: 'reason', render: reason },
    { title: t('colSince'), dataIndex: 'created_at', width: 150, render: (v: string) => <span className="num muted" style={{ fontSize: 13 }}>{dateTimeShort(v, lang)}</span> },
    {
      title: t('actions'), key: 'a', width: 100,
      render: (_, e) => (
        <Popconfirm title={t('confirmRemoveBl', { name: e.name })} okText={t('remove')} cancelText={t('cancel')} onConfirm={() => remove(e)}>
          <button type="button" className="btn-link">{t('remove')}</button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <>
      <p className="muted" style={{ fontSize: 14, maxWidth: 640, margin: '0 0 20px', lineHeight: 1.6 }}>{t('blacklistRule')}</p>
      <div className="mg-toolbar">
        <Input.Search allowClear placeholder={t('searchPeople')} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
        <span className="grow" />
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>{t('addToBlacklist')}</button>
      </div>

      {!list.loading && list.data.length === 0 ? <EmptyNote>{t('blacklistEmpty')}</EmptyNote> : (
        <Table<Entry> className="mg-table" rowKey="id" size="middle" loading={list.loading} dataSource={shown} columns={columns}
          locale={{ emptyText: <span className="muted">{t('noMatches')}</span> }} pagination={{ defaultPageSize: 20, showTotal: (n) => t('totalN', { n }) }} scroll={{ x: 600 }} />
      )}

      <Modal title={t('addToBlacklist')} open={open} onCancel={close} footer={null} destroyOnHidden>
        <Form form={form} layout="vertical" requiredMark={false} onFinish={add}>
          <Form.Item name="email" label={t('colPerson')} rules={[{ required: true, message: t('pickPersonRequired') }]}><UserPicker /></Form.Item>
          <Form.Item name="reason" label={t('fReason')}><Input placeholder={t('fReasonPh')} maxLength={100} /></Form.Item>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>{t('addToBlacklist')}</button>
            <button type="button" className="btn" onClick={close}>{t('cancel')}</button>
          </div>
        </Form>
      </Modal>
    </>
  );
}

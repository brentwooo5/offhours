'use client';

import React, { useState, useEffect, useCallback, useRef, use } from 'react';
import { Modal, Form, App, Skeleton, Select, Avatar, Spin } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import Link from 'next/link';
import { getDisplayStatus, canRegister } from '@/lib/activity-status';
import { useI18n, type DictKey } from '@/lib/i18n';
import { STATUS_KEY, countdown, dateTime, dayOfMonth, downloadIcs, modeKey, monthShort, timeRange, weekday } from '@/lib/format';
import { useMe } from '@/lib/useMe';

interface Activity {
  id: number;
  title: string;
  category: string;
  location: string;
  address?: string | null;
  start_time: string;
  end_time: string;
  capacity: number;
  registered_count: number;
  description: string;
  organizer_name: string;
  status: string;
  cancel_deadline_hours: number;
  allow_transfer: number;
  registration_mode: string;
  club_name?: string | null;
  club_id?: number | null;
  intern_quota?: number | null;
  non_intern_quota?: number | null;
  registration_start_time?: string | null;
  registration_deadline?: string | null;
  cover_image?: string | null;
}

interface Registration {
  id: number;
  activity_id: number;
  user_id: number;
  user_name: string;
  reg_status: string;
}

interface TransferOption { value: string; label: React.ReactNode; label_text: string }

const PinIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
  </svg>
);

export default function ActivityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { message, modal } = App.useApp();
  const { t, lang, city, cat } = useI18n();
  const [meKey, setMeKey] = useState(0);
  const me = useMe(meKey);

  const [activity, setActivity] = useState<Activity | null>(null);
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm] = Form.useForm();
  const [transferOptions, setTransferOptions] = useState<TransferOption[]>([]);
  const [transferSearching, setTransferSearching] = useState(false);
  const transferDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [reminderLoading, setReminderLoading] = useState(false);
  const [reminderAdded, setReminderAdded] = useState(false);
  const [now] = useState(() => Date.now());

  const fetchData = useCallback(async () => {
    try {
      const reqs: Promise<Response>[] = [fetch(`/api/activities/${id}`)];
      if (me.userId) reqs.push(fetch(`/api/activities/${id}/registrations?user_id=${me.userId}`));
      const [actRes, regRes] = await Promise.all(reqs);
      const actData = await actRes.json();
      setActivity(actData.activity || null);
      if (regRes) {
        const regData = await regRes.json();
        const mine = ((regData.registrations || []) as Registration[]).find(r => ['pending', 'success', 'attended'].includes(r.reg_status));
        setRegistration(mine || null);
      } else {
        setRegistration(null);
      }
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: the API answers in the reader's language
  }, [id, me.userId, lang]);

  useEffect(() => { if (me.ready) fetchData(); }, [fetchData, me.ready]);

  const refresh = () => { fetchData(); setMeKey(k => k + 1); };

  const handleRegister = async () => {
    if (!me.userId) { window.location.assign(`/signin?callbackUrl=${encodeURIComponent(`/activity/${id}`)}`); return; }
    setActionLoading(true);
    try {
      const res = await fetch(`/api/activities/${id}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: Number(me.userId) }),
      });
      const data = await res.json();
      if (res.ok) { message.success(t('msgRegistered')); refresh(); }
      else message.error(data.error || t('msgRegisterFail'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancel = () => {
    modal.confirm({
      title: t('confirmCancelTitle'),
      content: t('confirmCancelBody'),
      okText: t('confirmCancelOk'),
      cancelText: t('keep'),
      okButtonProps: { danger: true },
      onOk: async () => {
        setActionLoading(true);
        try {
          const res = await fetch(`/api/activities/${id}/cancel`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: Number(me.userId) }),
          });
          const data = await res.json();
          if (res.ok) { message.success(t('msgCancelled')); refresh(); }
          else message.error(data.error || t('msgCancelFail'));
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  const closeTransfer = () => { setTransferOpen(false); transferForm.resetFields(); setTransferOptions([]); };

  const handleTransfer = async (values: { targetUser: string }) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/activities/${id}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from_user_id: Number(me.userId), to_email: values.targetUser }),
      });
      const data = await res.json();
      if (res.ok) { message.success(t('msgTransferred', { name: data.to_user_name })); closeTransfer(); refresh(); }
      else message.error(data.error || t('msgTransferFail'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleTransferSearch = (val: string) => {
    if (transferDebounce.current) clearTimeout(transferDebounce.current);
    if (!val.trim()) { setTransferOptions([]); return; }
    transferDebounce.current = setTimeout(async () => {
      setTransferSearching(true);
      try {
        const res = await fetch(`/api/user-search?name=${encodeURIComponent(val)}`);
        const data = await res.json();
        setTransferOptions((data.users || []).map((u: { name: string; email: string; department: string; avatarUrl: string }) => ({
          value: u.email,
          label_text: `${u.name}  ${u.email}`,
          label: (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Avatar src={u.avatarUrl || undefined} size={24} icon={<UserOutlined />} />
              <div>
                <div style={{ fontWeight: 500, fontSize: 13 }}>{u.name}</div>
                <div style={{ color: '#5C5C5C', fontSize: 12 }}>{u.department} · {u.email}</div>
              </div>
            </div>
          ),
        })));
      } finally {
        setTransferSearching(false);
      }
    }, 300);
  };

  const handleReminder = async () => {
    if (reminderAdded) return;
    if (!me.userId) { window.location.assign(`/signin?callbackUrl=${encodeURIComponent(`/activity/${id}`)}`); return; }
    setReminderLoading(true);
    try {
      await fetch(`/api/activities/${id}/reminder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: me.userId }),
      });
      setReminderAdded(true);
      message.success(t('msgReminder'));
    } catch {
      message.error(t('msgReminderFail'));
    } finally {
      setReminderLoading(false);
    }
  };

  if (loading) {
    return <div className="wrap" style={{ paddingTop: 40 }}><Skeleton active paragraph={{ rows: 10 }} /></div>;
  }

  if (!activity) {
    return (
      <div className="wrap" style={{ paddingTop: 40 }}>
        <p style={{ fontSize: 16 }}>{t('notFound')}</p>
        <Link href="/" className="btn">{t('backToList')}</Link>
      </div>
    );
  }

  const a = activity;
  const status = getDisplayStatus(a);
  const isEnded = status.key === 'ended';
  const start = new Date(a.start_time);
  const cancelDeadline = new Date(start.getTime() - a.cancel_deadline_hours * 3_600_000);
  const canCancel = now < cancelDeadline.getTime();
  const unlimited = a.capacity === 0;
  const lottery = a.registration_mode === 'lottery';
  const isFull = !unlimited && !lottery && a.registered_count >= a.capacity;
  const pct = unlimited ? 0 : Math.min(100, (a.registered_count / a.capacity) * 100);
  const hasQuota = (a.intern_quota ?? 0) > 0 || (a.non_intern_quota ?? 0) > 0;
  const deadlineIso = a.registration_deadline || a.start_time;
  const canManage = me.role === 'admin' || (me.role === 'leader' && a.club_id != null && me.managedClubIds.includes(a.club_id));

  const registerLabel: DictKey =
    status.key === 'ended' ? 'btnEnded'
    : status.key === 'preparing' ? 'btnNotOpen'
    : status.key === 'pending_start' ? 'btnClosed'
    : status.key === 'ongoing' ? 'btnOngoing'
    : isFull ? 'btnFull'
    : lottery ? 'btnEnterDraw' : 'btnSignUp';
  const registerEnabled = canRegister(a) && !isFull && !me.isBlacklisted;

  const myStatusKey: DictKey | null = !registration ? null
    : registration.reg_status === 'success' ? 'regSuccess'
    : registration.reg_status === 'attended' ? 'regAttended' : 'regPending';

  const timeline: { label: DictKey; value: string; hot?: boolean }[] = [];
  if (a.registration_start_time) {
    timeline.push({ label: status.key === 'preparing' ? 'signUpOpens' : 'signUpOpened', value: dateTime(a.registration_start_time, lang), hot: status.key === 'preparing' });
  }
  timeline.push({
    label: status.key === 'registering' || status.key === 'preparing' ? 'signUpCloses' : 'signUpClosed',
    value: dateTime(deadlineIso, lang) + (status.key === 'registering' ? ` · ${countdown(deadlineIso, t)}` : ''),
    hot: status.key === 'registering',
  });
  if (!isEnded) timeline.push({ label: 'cancelBy', value: `${dateTime(cancelDeadline.toISOString(), lang)} (${t('cancelHours', { n: a.cancel_deadline_hours })})` });
  timeline.push({ label: 'transfer', value: a.allow_transfer === 1 ? t('transferAllowed') : t('transferNo') });
  timeline.push({ label: 'checkIn', value: t('checkInHow') });

  const calendarBtn = (
    <button type="button" className="btn" onClick={() => downloadIcs(a)}>{t('btnCalendar')}</button>
  );

  const mainAction = registration ? (
    !isEnded && (
      <button type="button" className="btn btn-block" style={{ color: '#B42318', borderColor: '#B42318' }} onClick={handleCancel} disabled={!canCancel || actionLoading}>
        {canCancel ? t('btnCancel') : t('btnCancelPassed')}
      </button>
    )
  ) : status.key === 'preparing' ? (
    <button type="button" className="btn btn-block" onClick={handleReminder} disabled={reminderAdded || reminderLoading}>
      {reminderAdded ? t('btnReminded') : t('btnRemind')}
    </button>
  ) : (
    <button type="button" className={`btn btn-block${registerEnabled ? ' btn-primary' : ' btn-muted'}`} style={{ minHeight: 48, fontSize: 16 }} onClick={handleRegister} disabled={!registerEnabled || actionLoading}>
      {t(registerLabel)}
    </button>
  );

  return (
    <div>
      <style>{`
        .ev { display: flex; flex-wrap: wrap; gap: 56px; align-items: flex-start; margin-top: 24px; }
        .ev-main { flex: 999 1 560px; min-width: 0; }
        .ev-side { flex: 1 1 320px; min-width: 0; position: sticky; top: 88px; border: 1px solid var(--ink); background: #FFFFFF; }
        .ev-row { padding: 18px 20px; border-bottom: 1px solid var(--rule); }
        .ev-row:last-child { border-bottom: 0; }
        .ev-tile { width: 56px; height: 56px; border: 1px solid var(--ink); flex: none; display: flex; align-items: center; justify-content: center; }
        .ev-tl { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; font-size: 14px; }
        .ev-tl li { display: flex; justify-content: space-between; gap: 16px; }
        .ev-tl li span:last-child { text-align: right; }
        .ev-bottom { display: none; }
        .club-card { display: flex; align-items: center; gap: 16px; text-decoration: none; border: 1px solid var(--rule); padding: 16px; max-width: 520px; color: var(--ink); }
        .club-card:hover { border-color: var(--ink); }
        @media (max-width: 900px) {
          .ev { gap: 32px; }
          .ev-side { position: static; }
          .ev-bottom { display: flex; gap: 10px; position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; background: #FFFFFF; border-top: 1px solid var(--ink); padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); }
          .ev-bottom > * { flex: 1; }
          .ev-page { padding-bottom: 96px; }
        }
      `}</style>

      <div className="wrap ev-page" style={{ paddingTop: 28, paddingBottom: 72 }}>
        <Link href="/" className="muted" style={{ fontSize: 14, textDecoration: 'none' }}>{t('backToList')}</Link>

        <div className="ev">
          <div className="ev-main">
            <div className="muted" style={{ fontSize: 14 }}>{cat(a.category)} · {city(a.location)}</div>
            <h1 className="display" style={{ margin: '8px 0 0', fontSize: 'clamp(32px, 5vw, 52px)', fontWeight: 700, lineHeight: 1.05 }}>{a.title}</h1>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px 32px', marginTop: 24 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <div style={{ width: 56, border: '1px solid #111111', textAlign: 'center', flex: 'none' }}>
                  <div style={{ background: '#111111', color: '#FFFFFF', fontSize: 11, fontWeight: 600, padding: '3px 0' }}>{monthShort(start, lang)}</div>
                  <div className="display" style={{ fontSize: 24, fontWeight: 700, padding: '4px 0' }}>{dayOfMonth(start)}</div>
                </div>
                <div style={{ fontSize: 15, lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 600 }}>{weekday(start, lang, true)}</div>
                  <div className="muted num">{timeRange(a.start_time, a.end_time, lang)}</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', minWidth: 0 }}>
                <div className="ev-tile"><PinIcon /></div>
                <div style={{ fontSize: 15, lineHeight: 1.5, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{city(a.location)}</div>
                  {a.address ? <div className="muted">{a.address}</div> : null}
                </div>
              </div>
            </div>

            {a.cover_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.cover_image} alt="" style={{ display: 'block', width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', marginTop: 32, background: '#EDEDED' }} />
            ) : null}

            <section style={{ marginTop: 36 }}>
              <h2 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 600 }}>{t('about')}</h2>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.7, maxWidth: 680, whiteSpace: 'pre-wrap' }}>{a.description || t('noDescription')}</p>
            </section>

            {(a.club_name || a.organizer_name) && (
              <section style={{ marginTop: 36, borderTop: '1px solid #E4E4E4', paddingTop: 24 }}>
                <h2 style={{ margin: '0 0 14px', fontSize: 18, fontWeight: 600 }}>{t('organisedBy')}</h2>
                {a.club_id ? (
                  <Link href={`/clubs/${a.club_id}`} className="club-card">
                    <span className="display" style={{ width: 48, height: 48, flex: 'none', background: '#111111', color: '#FFFFFF', fontWeight: 700, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {(a.club_name || '?').slice(0, 2).toUpperCase()}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 16, fontWeight: 600 }}>{a.club_name}</span>
                      {a.organizer_name ? <span className="muted" style={{ display: 'block', fontSize: 13, marginTop: 2 }}>{a.organizer_name}</span> : null}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 600, flex: 'none' }}>{t('viewClub')}</span>
                  </Link>
                ) : (
                  <p style={{ margin: 0, fontSize: 15 }}>{a.organizer_name}</p>
                )}
              </section>
            )}
          </div>

          <aside className="ev-side" aria-label={t('myStatus')}>
            <div className="ev-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span style={{ background: status.key === 'registering' ? '#C2410C' : '#111111', color: '#FFFFFF', fontSize: 13, fontWeight: 600, padding: '5px 10px' }}>
                {t(STATUS_KEY[status.key])}
              </span>
              <span className="muted" style={{ fontSize: 13 }}>{t(modeKey(a))}</span>
            </div>

            <div className="ev-row">
              <div className="num" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
                <span style={{ fontWeight: 600 }}>{unlimited ? t('registeredN', { n: a.registered_count }) : t('spots', { a: a.registered_count, b: a.capacity })}</span>
                {!unlimited && <span className="muted">{isFull ? t('full') : t('spotsLeft', { n: Math.max(0, a.capacity - a.registered_count) })}</span>}
              </div>
              {!unlimited && <div className="bar" style={{ height: 6, marginTop: 10 }}><span style={{ width: `${pct}%` }} /></div>}
              {hasQuota && <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>{t('quotaSplit', { a: a.intern_quota ?? 0, b: a.non_intern_quota ?? 0 })}</div>}
              {lottery && <div className="muted" style={{ fontSize: 13, marginTop: 8, lineHeight: 1.5 }}>{t('lotteryNote')}</div>}
            </div>

            <div className="ev-row">
              <ol className="ev-tl">
                {timeline.map(row => (
                  <li key={row.label}>
                    <span style={{ color: row.hot ? '#C2410C' : '#5C5C5C', fontWeight: row.hot ? 600 : 400, flex: 'none' }}>{t(row.label)}</span>
                    <span style={{ fontWeight: row.hot ? 600 : 400 }}>{row.value}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="ev-row" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {myStatusKey && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
                  <span style={{ width: 8, height: 8, background: '#111111', borderRadius: '50%', flex: 'none', marginTop: 6 }} />
                  {t(myStatusKey)}
                </div>
              )}
              {mainAction}
              {registration && !isEnded && a.allow_transfer === 1 && registration.reg_status === 'success' && (
                <button type="button" className="btn btn-block" onClick={() => setTransferOpen(true)} disabled={actionLoading}>{t('btnTransfer')}</button>
              )}
              {!isEnded && calendarBtn}
              {canManage && <Link href={`/activity/${id}/registrations`} className="btn btn-block">{t('btnManage')}</Link>}
              {me.isBlacklisted ? (
                <div className="warn"><b>{t('bannedTitle')}</b>{t('bannedBody')}</div>
              ) : me.consecutiveAbsences >= 2 ? (
                <div className="warn"><b>{t('noShowsTitle', { n: me.consecutiveAbsences })}</b>{t('noShowsBody')}</div>
              ) : null}
            </div>
          </aside>
        </div>
      </div>

      {!isEnded && (
        <div className="ev-bottom">
          {calendarBtn}
          {mainAction}
        </div>
      )}

      <Modal title={t('transferTitle')} open={transferOpen} onCancel={closeTransfer} footer={null}>
        <p className="muted" style={{ margin: '0 0 16px' }}>{t('transferHelp')}</p>
        <Form form={transferForm} onFinish={handleTransfer} layout="vertical">
          <Form.Item name="targetUser" label={t('transferTo')} rules={[{ required: true, message: t('transferPick') }]}>
            <Select
              showSearch={{ filterOption: false, onSearch: handleTransferSearch }}
              notFoundContent={transferSearching ? <Spin size="small" /> : t('transferSearch')}
              options={transferOptions}
              placeholder={t('transferSearch')}
              allowClear
              optionLabelProp="label_text"
              style={{ width: '100%' }}
            />
          </Form.Item>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" className="btn btn-primary" disabled={actionLoading}>{t('transferConfirm')}</button>
            <button type="button" className="btn" onClick={closeTransfer}>{t('cancel')}</button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}

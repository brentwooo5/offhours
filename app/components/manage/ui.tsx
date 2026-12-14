'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Avatar, Select, Spin } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { useI18n, type DictKey } from '@/lib/i18n';
import type { ViewerInfo } from '@/lib/useViewer';

/* ── Status vocabulary ─────────────────────────────────────────── */

export type Tone = 'ink' | 'accent' | 'ok' | 'warn' | 'bad' | 'muted' | 'line';

export function Pill({ tone = 'line', children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export const REG_STATUS: Record<string, { key: DictKey; tone: Tone }> = {
  pending: { key: 'rsPending', tone: 'line' },
  success: { key: 'rsSuccess', tone: 'ink' },
  failed: { key: 'rsFailed', tone: 'muted' },
  attended: { key: 'rsAttended', tone: 'ok' },
  absent: { key: 'rsAbsent', tone: 'bad' },
  cancelled: { key: 'rsCancelled', tone: 'muted' },
  transferred: { key: 'rsTransferred', tone: 'muted' },
};

export const CLAIM_STATUS: Record<string, { key: DictKey; tone: Tone }> = {
  pending: { key: 'csPending', tone: 'warn' },
  approved: { key: 'csApproved', tone: 'ok' },
  rejected: { key: 'csRejected', tone: 'bad' },
};

export function RegPill({ status }: { status: string }) {
  const { t } = useI18n();
  const s = REG_STATUS[status];
  return <Pill tone={s?.tone ?? 'line'}>{s ? t(s.key) : status}</Pill>;
}

/* ── Page frame ────────────────────────────────────────────────── */

export interface TabDef { href: string; label: DictKey; exact?: boolean }

/** Title row + underline tabs shared by the leader console and the admin area. */
export function ManageHeader({ title, sub, tabs, actions }: { title: string; sub?: React.ReactNode; tabs?: TabDef[]; actions?: React.ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname() || '';
  return (
    <div className="mg-head">
      <div className="mg-title-row">
        <div style={{ minWidth: 0 }}>
          <h1 className="mg-title display">{title}</h1>
          {sub ? <div className="mg-sub muted">{sub}</div> : null}
        </div>
        {actions ? <div className="mg-actions">{actions}</div> : null}
      </div>
      {tabs && (
        <nav className="mg-tabs" aria-label={title}>
          {tabs.map((tab) => {
            const on = tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(tab.href + '/');
            return <Link key={tab.href} href={tab.href} aria-current={on ? 'page' : undefined}>{t(tab.label)}</Link>;
          })}
        </nav>
      )}
    </div>
  );
}

/** Shown instead of a page when the viewer can't use it. */
export function Gate({ viewer, need, children }: { viewer: ViewerInfo; need: 'signedIn' | 'manager' | 'admin'; children: React.ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname() || '/';
  if (!viewer.ready) return <div className="wrap" style={{ paddingTop: 48 }}><div className="skel" style={{ height: 36, width: 220 }} /><div className="skel" style={{ height: 160, marginTop: 24 }} /></div>;
  const ok = need === 'signedIn' ? !!viewer.user
    : need === 'admin' ? viewer.isAdmin
    : viewer.isAdmin || viewer.isLeader;
  if (ok) return <>{children}</>;
  const msg: DictKey = !viewer.user ? 'needSignIn' : need === 'admin' ? 'needAdmin' : 'needLeader';
  return (
    <div className="wrap" style={{ paddingTop: 64, paddingBottom: 64, maxWidth: 640 }}>
      <p style={{ fontSize: 18, lineHeight: 1.5, margin: '0 0 20px' }}>{t(msg)}</p>
      <Link href={`/signin?callbackUrl=${encodeURIComponent(pathname)}`} className="btn btn-primary">{t(viewer.user ? 'switchUser' : 'goSignIn')}</Link>
    </div>
  );
}

/* ── Numbers ───────────────────────────────────────────────────── */

export interface LedgerItem { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: 'accent' | 'bad' }

/** A ruled row of figures: label above, number below. */
export function Ledger({ items, loading }: { items: LedgerItem[]; loading?: boolean }) {
  return (
    <dl className="ledger">
      {items.map((it) => (
        <div key={it.label} className="ledger-cell">
          <dt>{it.label}</dt>
          <dd className={`display num${it.tone ? ` ledger-${it.tone}` : ''}`}>{loading ? <span className="skel" style={{ display: 'inline-block', width: 64, height: 28 }} /> : it.value}</dd>
          {it.note ? <div className="ledger-note muted">{it.note}</div> : null}
        </div>
      ))}
    </dl>
  );
}

/** Horizontal share bar. `value` and `max` in the same unit; `extra` stacks a lighter segment after it. */
export function Meter({ value, max, extra = 0, tone = 'ink', height = 6 }: { value: number; max: number; extra?: number; tone?: 'ink' | 'accent' | 'bad'; height?: number }) {
  const w = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const w2 = max > 0 ? Math.min(100 - w, (extra / max) * 100) : 0;
  return (
    <div className="meter" style={{ height }} aria-hidden="true">
      <span className={`meter-${tone}`} style={{ width: `${w}%` }} />
      {w2 > 0 && <span className="meter-extra" style={{ width: `${w2}%` }} />}
    </div>
  );
}

/* ── Lists ─────────────────────────────────────────────────────── */

export interface AttnItem { key: string; text: React.ReactNode; href?: string; onClick?: () => void; action: string }

/** Short list of things that need doing, each with one action. Renders nothing when empty. */
export function Attention({ items }: { items: AttnItem[] }) {
  const { t } = useI18n();
  if (items.length === 0) return null;
  return (
    <section className="attn" aria-label={t('needsAttention')}>
      <h2 className="attn-head">{t('needsAttention')}</h2>
      <ul>
        {items.map((it) => (
          <li key={it.key}>
            <span className="attn-dot" aria-hidden="true" />
            <span className="attn-text">{it.text}</span>
            {it.href ? <Link href={it.href} className="attn-go">{it.action}</Link>
              : <button type="button" className="attn-go" onClick={it.onClick}>{it.action}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function EmptyNote({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="empty-note">
      <p>{children}</p>
      {action}
    </div>
  );
}

/** Filter chips with counts. */
export function Segments<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; count?: number }[]; label: string }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {items.map((it) => (
        <button key={it.value} type="button" className="chip" aria-pressed={value === it.value} onClick={() => onChange(it.value)}>
          {it.label}{it.count != null ? <span className="chip-count num">{it.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/* ── People picker ─────────────────────────────────────────────── */

interface PickedUser { name: string; email: string; avatarUrl: string }

/** Searches everyone who has signed in. Value is an email (or emails with `multiple`). */
export function UserPicker({ value, onChange, multiple, id }: { value?: string | string[]; onChange?: (v: string | string[] | undefined) => void; multiple?: boolean; id?: string }) {
  const { t } = useI18n();
  const [options, setOptions] = useState<{ value: string; label: React.ReactNode; label_text: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  const search = (q: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (!q.trim()) { setOptions([]); return; }
    timer.current = setTimeout(async () => {
      const mine = ++seq.current;
      setSearching(true);
      try {
        const data = await fetch(`/api/user-search?q=${encodeURIComponent(q)}`).then((r) => r.json());
        if (mine !== seq.current) return;
        setOptions(((data.users || []) as PickedUser[]).map((u) => ({
          value: u.email,
          label_text: u.name,
          label: (
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar src={u.avatarUrl || undefined} size={24} icon={<UserOutlined />} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 500 }}>{u.name}</span>
                <span className="muted" style={{ display: 'block', fontSize: 12 }}>{u.email}</span>
              </span>
            </span>
          ),
        })));
      } finally {
        if (mine === seq.current) setSearching(false);
      }
    }, 250);
  };

  // Keep already-chosen emails visible even before a search has run.
  const chosen = (Array.isArray(value) ? value : value ? [value] : []).filter((e) => !options.some((o) => o.value === e))
    .map((e) => ({ value: e, label: e, label_text: e }));

  return (
    <Select
      id={id}
      mode={multiple ? 'multiple' : undefined}
      value={value}
      onChange={onChange}
      showSearch={{ filterOption: false, onSearch: search }}
      notFoundContent={searching ? <Spin size="small" /> : t('pickPerson')}
      options={[...chosen, ...options]}
      optionLabelProp="label_text"
      placeholder={t('pickPerson')}
      allowClear
      style={{ width: '100%' }}
      // Inside a modal the first open can measure the field mid zoom-in and come out ~90px wide.
      styles={{ popup: { root: { minWidth: 280 } } }}
    />
  );
}

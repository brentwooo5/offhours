'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { useViewer } from '@/lib/useViewer';
import { dateTime } from '@/lib/format';

interface ActivityInfo { id: number; title: string; start_time: string; location: string }
type Result = { kind: 'done' | 'already' } | { kind: 'error'; text: string } | null;

export default function CheckinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { t, lang, city } = useI18n();
  const viewer = useViewer();
  const act = useFetch<ActivityInfo | null>(`/api/checkin/${token}`, (j) => (j as { activity?: ActivityInfo }).activity ?? null, null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);

  const checkIn = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/checkin/${token}`, { method: 'POST' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setResult({ kind: 'error', text: d.error || t('checkinFailed') });
      else setResult({ kind: d.already ? 'already' : 'done' });
    } catch {
      setResult({ kind: 'error', text: t('networkError') });
    } finally { setBusy(false); }
  };

  const a = act.data;
  const ok = result?.kind === 'done' || result?.kind === 'already';

  return (
    <main className="wrap" style={{ maxWidth: 480, paddingTop: 56, paddingBottom: 80 }}>
      <p className="muted" style={{ fontSize: 14, margin: '0 0 12px' }}>{t('checkinTitle')}</p>
      {act.loading || !viewer.ready ? (
        <><div className="skel" style={{ height: 40, marginBottom: 12 }} /><div className="skel" style={{ height: 20, width: '60%' }} /></>
      ) : act.error || !a ? (
        <p style={{ fontSize: 18 }}>{t('notFound')}</p>
      ) : (
        <>
          <h1 className="mg-title" style={{ margin: '0 0 8px' }}>{a.title}</h1>
          <p className="num" style={{ fontSize: 15, margin: '0 0 32px', color: 'var(--muted)' }}>{dateTime(a.start_time, lang)} · {city(a.location)}</p>

          <div style={{ borderTop: '1px solid var(--ink)', paddingTop: 24 }}>
            {ok ? (
              <div role="status" aria-live="polite">
                <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" style={{ display: 'block', marginBottom: 12 }}>
                  <rect width="40" height="40" fill="var(--ink)" /><path d="M11 21l6 6 12-14" stroke="#fff" strokeWidth="3" fill="none" />
                </svg>
                <p style={{ fontSize: 22, fontWeight: 600, fontFamily: 'var(--font-display)', margin: '0 0 20px' }}>
                  {result?.kind === 'already' ? t('checkinAlready') : t('checkinDone')}
                </p>
                <Link href={`/activity/${a.id}`} className="btn">{t('backToActivity')}</Link>
              </div>
            ) : !viewer.user ? (
              <>
                <p style={{ fontSize: 15, margin: '0 0 16px' }}>{t('checkinSignIn')}</p>
                <Link href={`/signin?callbackUrl=${encodeURIComponent(`/checkin/${token}`)}`} className="btn btn-primary">{t('goSignIn')}</Link>
              </>
            ) : (
              <>
                <p className="muted" style={{ fontSize: 14, margin: '0 0 16px' }}>{t('checkinAs', { name: viewer.user.name })}</p>
                <button type="button" className="btn btn-primary" style={{ width: '100%', height: 52, fontSize: 16 }} onClick={checkIn} disabled={busy}>
                  {busy ? t('loading') : t('checkinBtn')}
                </button>
                {result?.kind === 'error' && <div className="warn" role="alert" style={{ marginTop: 16 }}>{result.text}</div>}
              </>
            )}
          </div>
        </>
      )}
    </main>
  );
}

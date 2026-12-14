'use client';

import { useState } from 'react';
import { signIn, signOut } from 'next-auth/react';
import { useI18n, type DictKey } from '@/lib/i18n';
import { syncIdentity } from '@/lib/identity';

type Persona = { key: string; name: string; name_en: string };
const COPY: Record<string, { label: DictKey; desc: DictKey }> = {
  member: { label: 'personaMember', desc: 'personaMemberDesc' },
  leader: { label: 'personaLeader', desc: 'personaLeaderDesc' },
  admin: { label: 'personaAdmin', desc: 'personaAdminDesc' },
};

export default function SigninClient({ next, error, currentName, currentNameEn, personas, github, publicDemo }: {
  next: string; error: boolean; currentName: string | null; currentNameEn: string | null; personas: Persona[]; github: boolean; publicDemo: boolean;
}) {
  const { t, lang } = useI18n();
  const nameOf = (p: Persona) => (lang === 'en' ? p.name_en : p.name);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(error);

  const asPersona = async (key: string) => {
    setBusy(key);
    setFailed(false);
    const res = await signIn('demo', { persona: key, redirect: false });
    if (!res || res.error) { setBusy(null); setFailed(true); return; }
    await syncIdentity();
    window.location.assign(next); // full load so every page starts from the new identity
  };

  const out = async () => {
    setBusy('out');
    await signOut({ redirect: false });
    await syncIdentity();
    window.location.assign('/');
  };

  return (
    <div className="wrap" style={{ maxWidth: 720, paddingTop: 56, paddingBottom: 80 }}>
      <style>{`
        .persona { display: grid; grid-template-columns: 56px 1fr auto; gap: 20px; align-items: center; padding: 20px 0; border-top: 1px solid #E4E4E4; }
        .persona:last-child { border-bottom: 1px solid #E4E4E4; }
        .persona-tile { width: 56px; height: 56px; background: #111111; color: #FFFFFF; display: grid; place-items: center; font-size: 20px; font-weight: 700; }
        @media (max-width: 560px) { .persona { grid-template-columns: 44px 1fr; } .persona-tile { width: 44px; height: 44px; font-size: 16px; } .persona .btn { grid-column: 1 / -1; } }
      `}</style>
      <h1 className="display" style={{ fontSize: 'clamp(32px, 6vw, 48px)', lineHeight: 1.05, margin: '0 0 16px', fontWeight: 700 }}>
        {t('signinTitle')}
      </h1>
      <p className="muted" style={{ fontSize: 16, lineHeight: 1.6, margin: '0 0 32px', maxWidth: 560 }}>{t('signinLead')}</p>
      {publicDemo && <p style={{ fontSize: 14, lineHeight: 1.6, margin: '-16px 0 32px', maxWidth: 560, borderLeft: '2px solid #C2410C', paddingLeft: 12 }}>{t('signinPublicDemo')}</p>}

      {failed && <div className="warn" role="alert" style={{ marginBottom: 24 }}>{t('signinFailed')}</div>}

      {personas.length > 0 && (
        <div>
          {personas.map((p) => {
            const c = COPY[p.key];
            return (
              <div key={p.key} className="persona">
                <div className="persona-tile display" aria-hidden>{nameOf(p).slice(0, 1)}</div>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 600 }}>
                    {nameOf(p)} <span className="muted" style={{ fontWeight: 400, fontSize: 14 }}>· {c ? t(c.label) : p.key}</span>
                  </div>
                  {c && <div className="muted" style={{ fontSize: 14, lineHeight: 1.5, marginTop: 4 }}>{t(c.desc)}</div>}
                </div>
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => asPersona(p.key)}>
                  {busy === p.key ? '…' : t('signinAs', { name: nameOf(p) })}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {github && (
        <div style={{ marginTop: 32 }}>
          {personas.length > 0 && <div className="section-label" style={{ marginBottom: 12 }}>{t('signinOr')}</div>}
          <button type="button" className="btn btn-block" disabled={!!busy} onClick={() => { setBusy('github'); signIn('github', { callbackUrl: next }); }}>
            {t('signinGithub')}
          </button>
        </div>
      )}

      {currentName && (
        <div style={{ marginTop: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: 14 }}>{t('signinCurrent', { name: (lang === 'en' && currentNameEn) || currentName })}</span>
          <button type="button" className="btn" disabled={!!busy} onClick={out}>{t('signOut')}</button>
        </div>
      )}
    </div>
  );
}

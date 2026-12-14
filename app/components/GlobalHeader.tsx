'use client';

import React, { useState } from 'react';
import { Avatar, Drawer } from 'antd';
import { UserOutlined, MenuOutlined } from '@ant-design/icons';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n, type DictKey } from '@/lib/i18n';
import { useStored } from '@/lib/storage';

const NAV_ITEMS: { key: DictKey; href: string; role?: 'leader' | 'admin' }[] = [
  { key: 'navDiscover', href: '/' },
  { key: 'navClubs', href: '/clubs' },
  { key: 'navManage', href: '/leader', role: 'leader' },
  { key: 'navDashboard', href: '/admin', role: 'admin' },
];

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/' || pathname.startsWith('/activity');
  return pathname === href || pathname.startsWith(href + '/');
}

export default function GlobalHeader() {
  const { lang, setLang, t } = useI18n();
  const userName = useStored('userName');
  const userEmail = useStored('userEmail');
  const userAvatarUrl = useStored('userAvatarUrl');
  const userRole = useStored('userRole') || 'employee';
  const [menuOpen, setMenuOpen] = useState(false);

  const pathname = usePathname();

  // From the sign-in page itself, don't stack another callback onto it.
  const signinHref = !pathname || pathname.startsWith('/signin') ? '/signin' : `/signin?callbackUrl=${encodeURIComponent(pathname)}`;

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (item.role === 'leader') return userRole === 'leader' || userRole === 'admin';
    if (item.role === 'admin') return userRole === 'admin';
    return true;
  });

  const displayName = userName || userEmail;
  const langToggle = (
    <div role="group" aria-label="Language" style={{ display: 'flex', border: '1px solid #D0D0D0', borderRadius: 6, overflow: 'hidden', flex: 'none' }}>
      {(['zh', 'en'] as const).map(l => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          style={{
            border: 0, padding: '6px 10px', font: 'inherit', fontSize: 13, cursor: 'pointer', minWidth: 36,
            background: lang === l ? '#111111' : '#FFFFFF', color: lang === l ? '#FFFFFF' : '#5C5C5C',
          }}
        >
          {l === 'zh' ? '中' : 'EN'}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <style>{`
        .gh-nav a { text-decoration: none; color: #5C5C5C; padding: 6px 0 4px; border-bottom: 2px solid transparent; }
        .gh-nav a:hover { color: #111111; }
        .gh-nav a[aria-current="page"] { color: #111111; border-bottom-color: #111111; }
        .gh-user { display: flex; align-items: center; gap: 8px; text-decoration: none; color: #111111; font-size: 13px; }
        .gh-user:hover { color: #C2410C; }
        .gh-menu-btn { display: none; }
        @media (max-width: 760px) {
          .gh-nav, .gh-right { display: none !important; }
          .gh-menu-btn { display: flex; }
        }
      `}</style>
      <header style={{ background: '#FFFFFF', borderBottom: '1px solid #E4E4E4', position: 'sticky', top: 0, zIndex: 100 }}>
        <div className="wrap" style={{ height: 64, display: 'flex', alignItems: 'center', gap: 32 }}>
          <Link href="/" className="display" style={{ fontWeight: 700, fontSize: 22, textDecoration: 'none', color: '#111111', flex: 'none' }}>
            {t('brand')}<span style={{ color: '#C2410C' }}>.</span>
          </Link>

          <nav className="gh-nav" style={{ display: 'flex', gap: 24, fontSize: 14, fontWeight: 500, flexGrow: 1 }}>
            {visibleNav.map(item => (
              <Link key={item.href} href={item.href} aria-current={isActive(pathname, item.href) ? 'page' : undefined}>
                {t(item.key)}
              </Link>
            ))}
          </nav>

          <div className="gh-right" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {langToggle}
            {displayName ? (
              <Link href="/profile" className="gh-user" aria-current={pathname === '/profile' ? 'page' : undefined}>
                <Avatar src={userAvatarUrl || undefined} size={28} icon={<UserOutlined />} />
                <span style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayName}</span>
              </Link>
            ) : null}
            <Link href={signinHref} className="btn" style={{ minHeight: 36, padding: '6px 12px', fontSize: 13, fontWeight: 500, borderColor: '#D0D0D0', textDecoration: 'none' }}>
              {displayName ? t('switchUser') : t('signIn')}
            </Link>
          </div>

          <button
            type="button"
            className="gh-menu-btn"
            aria-label="Menu"
            onClick={() => setMenuOpen(true)}
            style={{ marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer' }}
          >
            <MenuOutlined style={{ fontSize: 20, color: '#111111' }} />
          </button>
        </div>
      </header>

      <Drawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        placement="right"
        size={280}
        styles={{ body: { padding: '16px 20px' } }}
        title={<span className="display" style={{ fontWeight: 700, fontSize: 18 }}>{t('brand')}<span style={{ color: '#C2410C' }}>.</span></span>}
      >
        <nav style={{ display: 'flex', flexDirection: 'column', marginBottom: 16 }}>
          {visibleNav.map(item => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              aria-current={isActive(pathname, item.href) ? 'page' : undefined}
              style={{ padding: '12px 0', fontSize: 16, textDecoration: 'none', fontWeight: isActive(pathname, item.href) ? 600 : 400, borderBottom: '1px solid #F0F0F0' }}
            >
              {t(item.key)}
            </Link>
          ))}
          {displayName && (
            <Link href="/profile" onClick={() => setMenuOpen(false)} style={{ padding: '12px 0', fontSize: 16, textDecoration: 'none', borderBottom: '1px solid #F0F0F0' }}>
              {t('profile')} · {displayName}
            </Link>
          )}
        </nav>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {langToggle}
          <Link href={signinHref} className="btn" style={{ flex: 1, textDecoration: 'none' }} onClick={() => setMenuOpen(false)}>
            {displayName ? t('switchUser') : t('signIn')}
          </Link>
        </div>
      </Drawer>
    </>
  );
}

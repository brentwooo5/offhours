'use client';

import { useEffect, useState } from 'react';
import { EVENT } from '@/lib/identity';

export interface ViewerInfo {
  ready: boolean;
  user: { id: number; name: string; email: string; image: string | null } | null;
  role: string;
  isAdmin: boolean;
  isLeader: boolean;
  managedClubs: { id: number; name: string }[];
}

const EMPTY: ViewerInfo = { ready: false, user: null, role: 'employee', isAdmin: false, isLeader: false, managedClubs: [] };

/** Who is signed in, straight from the Auth.js session (not the localStorage mirror). */
export function useViewer(): ViewerInfo {
  const [v, setV] = useState<ViewerInfo>(EMPTY);
  useEffect(() => {
    let cancelled = false;
    let lastKey = '';
    const load = () => fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const next: ViewerInfo = {
          ready: true, user: d.user ?? null, role: d.role ?? 'employee',
          isAdmin: !!d.isAdmin, isLeader: !!d.isLeader, managedClubs: d.managedClubs ?? [],
        };
        // Only re-render when who-you-are actually changed (the identity event fires on every sync).
        const key = JSON.stringify([next.user?.id, next.role, next.managedClubs.map((c) => c.id)]);
        if (key !== lastKey) { lastKey = key; setV(next); }
      })
      .catch(() => { if (!cancelled) setV((cur) => (cur.ready ? cur : { ...EMPTY, ready: true })); });
    load();
    // SessionBridge re-syncs on focus and after sign-in; follow it without reloading the page.
    window.addEventListener(EVENT, load);
    return () => { cancelled = true; window.removeEventListener(EVENT, load); };
  }, []);
  return v;
}

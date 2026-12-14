'use client';

import { useEffect } from 'react';

/**
 * The Auth.js session is the source of truth. These localStorage keys are a read-only mirror for
 * pages written before auth existed (leader, admin, profile). The server never trusts them.
 */
const KEYS = ['userId', 'userEmail', 'userName', 'userAvatarUrl', 'userRole', 'managedClubIds', 'leaderClubId'];
export const EVENT = 'offhours-storage';

export type MeResponse = {
  user: { id: number; name: string; email: string; image: string | null } | null;
  role: string;
  managedClubIds: number[];
};

function write(me: MeResponse) {
  if (!me.user) {
    KEYS.forEach((k) => localStorage.removeItem(k));
  } else {
    localStorage.setItem('userId', String(me.user.id));
    localStorage.setItem('userEmail', me.user.email);
    localStorage.setItem('userName', me.user.name);
    localStorage.setItem('userAvatarUrl', me.user.image ?? '');
    localStorage.setItem('userRole', me.role);
    localStorage.setItem('managedClubIds', JSON.stringify(me.managedClubIds));
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Fetch the session's identity and mirror it. Returns whether the mirrored user changed. */
export async function syncIdentity(): Promise<{ me: MeResponse; changed: boolean }> {
  const me: MeResponse = await fetch('/api/auth/me', { cache: 'no-store' }).then((r) => r.json());
  const before = localStorage.getItem('userId') ?? '';
  const beforeRole = localStorage.getItem('userRole') ?? '';
  write(me);
  const after = me.user ? String(me.user.id) : '';
  return { me, changed: before !== after || (!!me.user && beforeRole !== me.role) };
}

/** Mounted once in the layout: keeps the mirror honest (expired session, role change in another tab). */
export function SessionBridge() {
  useEffect(() => {
    let cancelled = false;
    // write() fires EVENT on every sync; useViewer listens and refreshes in place, so no page reloads are needed.
    const run = () => { if (!cancelled) syncIdentity().catch(() => {}); };
    run();
    const onFocus = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onFocus); };
  }, []);
  return null;
}

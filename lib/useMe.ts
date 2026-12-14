'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useStored } from './storage';

export interface MyRegistration {
  id: number;
  reg_status: string;
  activity_id: number;
  title: string;
  location: string;
  start_time: string;
  end_time: string;
}

export interface Me {
  ready: boolean;
  userId: string;
  email: string;
  role: string;
  managedClubIds: number[];
  registrations: MyRegistration[];
  consecutiveAbsences: number;
  isBlacklisted: boolean;
}

interface ProfileData {
  forUser: string;
  registrations: MyRegistration[];
  consecutiveAbsences: number;
  isBlacklisted: boolean;
}

const ACTIVE = ['pending', 'success', 'attended'];
export const isActiveReg = (s: string) => ACTIVE.includes(s);

const noop = () => () => {};
/** false during server render and hydration, true afterwards. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

/** The demo's current user (picked with "Switch") plus their sign-ups and attendance record. */
export function useMe(refreshKey = 0): Me {
  const hydrated = useHydrated();
  const userId = useStored('userId');
  const email = useStored('userEmail');
  const role = useStored('userRole') || 'employee';
  const managedRaw = useStored('managedClubIds');
  const managedClubIds = useMemo<number[]>(() => {
    try { return JSON.parse(managedRaw || '[]'); } catch { return []; }
  }, [managedRaw]);
  const [profile, setProfile] = useState<ProfileData | null>(null);

  useEffect(() => {
    if (!hydrated || !userId) return;
    let cancelled = false;
    fetch(`/api/profile?userId=${encodeURIComponent(userId)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (cancelled) return;
        setProfile({
          forUser: userId,
          registrations: data?.registrations ?? [],
          consecutiveAbsences: data?.consecutive_absences ?? 0,
          isBlacklisted: data?.is_blacklisted ?? false,
        });
      })
      .catch(() => { if (!cancelled) setProfile({ forUser: userId, registrations: [], consecutiveAbsences: 0, isBlacklisted: false }); });
    return () => { cancelled = true; };
  }, [hydrated, userId, refreshKey]);

  const current = profile && profile.forUser === userId ? profile : null;
  return {
    ready: hydrated && (!userId || current !== null),
    userId, email, role, managedClubIds,
    registrations: current?.registrations ?? [],
    consecutiveAbsences: current?.consecutiveAbsences ?? 0,
    isBlacklisted: current?.isBlacklisted ?? false,
  };
}

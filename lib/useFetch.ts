'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';

/**
 * GET a JSON endpoint. `url = null` skips the request. `reload()` fetches again.
 * Loading is derived from which request the data belongs to, so no state is set synchronously in the effect.
 */
export function useFetch<T>(url: string | null, pick: (json: unknown) => T, fallback: T) {
  const [n, setN] = useState(0);
  const { lang } = useI18n(); // content comes back in the reader's language, so refetch when it changes
  const want = url ? `${url}#${n}#${lang}` : null;
  const [state, setState] = useState<{ key: string | null; data: T; error: boolean }>({ key: null, data: fallback, error: false });

  useEffect(() => {
    if (!url || !want) return;
    let cancelled = false;
    fetch(url, { cache: 'no-store' })
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((json as { error?: string }).error || String(r.status));
        return json;
      })
      .then((json) => { if (!cancelled) setState({ key: want, data: pick(json), error: false }); })
      .catch(() => { if (!cancelled) setState((s) => ({ key: want, data: s.data, error: true })); });
    return () => { cancelled = true; };
    // pick is expected to be a stable inline selector; only the URL and reload counter drive refetches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want]);

  const reload = useCallback(() => setN((x) => x + 1), []);
  const fresh = state.key === want;
  return {
    data: url ? state.data : fallback,
    loading: !!url && state.key === null,
    refreshing: !!url && !fresh,
    error: fresh && state.error,
    reload,
  };
}

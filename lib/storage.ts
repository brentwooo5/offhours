'use client';

import { useSyncExternalStore } from 'react';

const EVENT = 'offhours-storage';

function subscribe(cb: () => void) {
  window.addEventListener('storage', cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(EVENT, cb);
  };
}

/** Read a localStorage key during render; '' on the server and before hydration. */
export function useStored(key: string): string {
  return useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key) ?? '',
    () => '',
  );
}

/** Write a localStorage key and tell every useStored() reader. */
export function setStored(key: string, value: string) {
  localStorage.setItem(key, value);
  window.dispatchEvent(new Event(EVENT));
}

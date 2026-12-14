import { dayKey } from '@/lib/format';
export function downloadCsv(filename: string, rows: string[][]): void {
  const bom = '﻿';
  const content = bom + rows.map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function todayStr(): string {
  return dayKey(new Date());
}

/** Safe for file names on every OS. */
export const fileSafe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60);

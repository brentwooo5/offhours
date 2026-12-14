import type { DisplayStatus } from './activity-status';
import type { DictKey, Lang } from './i18n';
import { APP_TZ, fromWall, wall } from './tz';

const pad = (n: number) => String(n).padStart(2, '0');

// All of these read China time (lib/tz.ts), so a visitor abroad sees the same times as the club.
export const hhmm = (d: Date) => { const w = wall(d); return `${pad(w.h)}:${pad(w.min)}`; };

export function sameDay(a: Date, b: Date) {
  return dayKey(a) === dayKey(b);
}

/** "07:00–09:00", or "Sat 07:00 – Sun 12:00" when it spans days */
export function timeRange(startIso: string, endIso: string, lang: Lang) {
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (sameDay(s, e)) return `${hhmm(s)}–${hhmm(e)}`;
  return `${hhmm(s)} – ${shortDate(e, lang)} ${hhmm(e)}`;
}

/** "19 Dec" / "12月19日" */
export function shortDate(d: Date, lang: Lang) {
  return lang === 'zh'
    ? `${wall(d).m}月${wall(d).d}日`
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: APP_TZ });
}

/** "Sat 19 Dec, 07:00" / "12月19日 周六 07:00" */
export function dateTime(iso: string, lang: Lang) {
  const d = new Date(iso);
  return lang === 'zh'
    ? `${shortDate(d, lang)} ${weekday(d, lang)} ${hhmm(d)}`
    : `${weekday(d, lang)} ${shortDate(d, lang)}, ${hhmm(d)}`;
}

export function weekday(d: Date, lang: Lang, long = false) {
  if (lang === 'zh') return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][wall(d).wd];
  return d.toLocaleDateString('en-GB', { weekday: long ? 'long' : 'short', timeZone: APP_TZ });
}

export function monthShort(d: Date, lang: Lang) {
  return lang === 'zh' ? `${wall(d).m}月` : d.toLocaleDateString('en-GB', { month: 'short', timeZone: APP_TZ }).toUpperCase();
}

/** The day of the month in China time. */
export const dayOfMonth = (d: Date) => wall(d).d;

export function dayKey(d: Date) {
  const w = wall(d);
  return `${w.y}-${pad(w.m)}-${pad(w.d)}`;
}

export const STATUS_KEY: Record<DisplayStatus['key'], DictKey> = {
  preparing: 'stPreparing',
  registering: 'stRegistering',
  pending_start: 'stPending',
  ongoing: 'stOngoing',
  ended: 'stEnded',
};

export function modeKey(a: { capacity: number; registration_mode: string }): DictKey {
  if (a.capacity === 0) return 'modeUnlimited';
  return a.registration_mode === 'lottery' ? 'modeLottery' : 'modeFirstCome';
}

/** Countdown to a future time: "in 2 days" / "in 5 h". Empty string if past. */
export function countdown(iso: string, t: (k: DictKey, v?: Record<string, number>) => string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return '';
  const h = Math.round(ms / 3_600_000);
  return h >= 48 ? t('inDays', { n: Math.round(h / 24) }) : t('inHours', { n: Math.max(1, h) });
}

/** Build an .ics file and start a download — works with any calendar app. */
export function downloadIcs(a: { id: number; title: string; start_time: string; end_time: string; location: string; address?: string | null; description?: string }) {
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Offhours//EN', 'BEGIN:VEVENT',
    `UID:offhours-${a.id}@offhours`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(a.start_time)}`,
    `DTEND:${stamp(a.end_time)}`,
    `SUMMARY:${esc(a.title)}`,
    `LOCATION:${esc([a.location, a.address].filter(Boolean).join(' · '))}`,
    `DESCRIPTION:${esc((a.description || '').slice(0, 500))}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${a.title.replace(/[\\/:*?"<>|]/g, '')}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}

/** "¥1,234" — whole yuan unless there are cents. */
export function money(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  return `¥${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** "14 Dec 19:00" / "12月14日 19:00" */
export function dateTimeShort(iso: string, lang: Lang) {
  const d = new Date(iso);
  return `${shortDate(d, lang)} ${hhmm(d)}`;
}

/** "14 Dec 2026" / "2026年12月14日" (accepts YYYY-MM-DD) */
export function dateLong(iso: string, lang: Lang) {
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const d = ymd ? fromWall(+ymd[1], +ymd[2], +ymd[3], 12) : new Date(iso);
  const w = wall(d);
  return lang === 'zh'
    ? `${w.y}年${w.m}月${w.d}日`
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: APP_TZ });
}

export const pct = (x: number | null | undefined, digits = 0) => (x == null ? '—' : `${(x * 100).toFixed(digits)}%`);

/** Stored as comma-separated text or a JSON array; read either. */
export function splitList(v: string | null | undefined): string[] {
  if (!v) return [];
  const s = v.trim();
  if (s.startsWith('[')) { try { return (JSON.parse(s) as unknown[]).map(String).filter(Boolean); } catch { /* fall through */ } }
  return s.split(/[,，、]/).map((x) => x.trim()).filter(Boolean);
}

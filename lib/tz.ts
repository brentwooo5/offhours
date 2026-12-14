// Every activity happens in mainland China, so dates and times are always shown and entered in
// China time, whatever the server's or the visitor's clock says. China has no daylight saving,
// so the offset is a constant +8 h.
export const APP_TZ = 'Asia/Shanghai';
const OFFSET_H = 8;

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
});
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Wall-clock fields in China time. m is 1–12; wd is 0 (Sun) – 6 (Sat). */
export interface Wall { y: number; m: number; d: number; h: number; min: number; wd: number }

export function wall(x: Date | string | number): Wall {
  const p = Object.fromEntries(parts.formatToParts(new Date(x)).map((q) => [q.type, q.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, wd: WD.indexOf(p.weekday) };
}

/** The instant at which China's clock reads this time. Out-of-range days/hours roll over. */
export function fromWall(y: number, m: number, d: number, h = 0, min = 0): Date {
  return new Date(Date.UTC(y, m - 1, d, h - OFFSET_H, min));
}

/** Current year in China (the budget year). */
export const chinaYear = () => wall(Date.now()).y;

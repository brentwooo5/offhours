'use client';

import dayjs, { type Dayjs } from 'dayjs';
import { fromWall, wall } from './tz';

// antd's pickers work in the browser's zone. To have everyone pick China time, hand the picker a
// value whose local fields equal China's wall clock, and read the picked fields back as China time.

/** Stored instant → picker value showing China time. */
export function toPicker(x: string | Date): Dayjs {
  const w = wall(x);
  return dayjs(new Date(w.y, w.m - 1, w.d, w.h, w.min));
}

/** Picker value (China wall clock) → ISO instant. */
export function fromPicker(d: Dayjs): string {
  return fromWall(d.year(), d.month() + 1, d.date(), d.hour(), d.minute()).toISOString();
}

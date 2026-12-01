/*
 * Pure rules for dragging on the day/week grid (D-059): snapping, which column a pointer is over,
 * and what a dropped appointment would clash with. Unit-tested in drag.test.ts.
 */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Nearest quarter hour. */
export const snap15 = (m: number) => Math.round(m / 15) * 15;

/** Start minute for a block dragged `dy` px from `origin`, kept inside the day. */
export function dropStart(
  origin: number,
  dy: number,
  pxPerMin: number,
  duration: number,
  dayStart: number,
  dayEnd: number,
) {
  return clamp(snap15(origin + dy / pxPerMin), dayStart, dayEnd - duration);
}

/** Column index under a pointer at `x` in a row of `count` equal columns. */
export function columnAt(x: number, left: number, width: number, count: number) {
  if (count < 1 || width <= 0) return 0;
  return clamp(Math.floor(((x - left) / width) * count), 0, count - 1);
}

/** Quarter-hour range covered by a press-drag across empty slots, end exclusive. */
export function slotRange(a: number, b: number) {
  return { from: Math.min(a, b), to: Math.max(a, b) + 15 };
}

const overlaps = (s1: number, e1: number, s2: number, e2: number) => s1 < e2 && s2 < e1;

export interface Busy {
  id?: string;
  start: number;
  end: number;
  status?: string;
  name?: string;
}

export type Clash = { kind: 'appointment'; name: string } | { kind: 'time-off' } | null;

/** What a block at [start, end) would clash with in a column; cancelled visits don't block. */
export function clashFor(
  moving: { id: string; start: number; end: number },
  appts: Busy[],
  off: Busy[],
): Clash {
  const hit = appts.find(
    (b) =>
      b.id !== moving.id &&
      b.status !== 'cancelled' &&
      overlaps(moving.start, moving.end, b.start, b.end),
  );
  if (hit) return { kind: 'appointment', name: hit.name ?? 'another visit' };
  if (off.some((o) => overlaps(moving.start, moving.end, o.start, o.end)))
    return { kind: 'time-off' };
  return null;
}

/** True when [start, end) sits inside one of the working ranges. */
export const withinHours = (start: number, end: number, ranges: Array<[number, number]>) =>
  ranges.some(([s, e]) => start >= s && end <= e);

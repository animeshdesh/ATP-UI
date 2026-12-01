import { describe, expect, it } from 'vitest';
import { revealOpens, swipeOutcome } from '@atp/ui';
import { clashFor, columnAt, dropStart, slotRange, snap15, withinHours } from './drag';

describe('calendar drag rules', () => {
  it('snaps to quarter hours and keeps the block inside the day', () => {
    expect(snap15(607)).toBe(600);
    expect(snap15(608)).toBe(615);
    // 0.825 px/min: 66 px down from 10:00 is 80 min → 11:20 → 11:15
    expect(dropStart(600, 66, 0.825, 45, 480, 1200)).toBe(675);
    expect(dropStart(600, -1000, 0.825, 45, 480, 1200)).toBe(480);
    expect(dropStart(600, 5000, 0.825, 45, 480, 1200)).toBe(1155);
  });

  it('finds the column under the pointer', () => {
    expect(columnAt(10, 0, 300, 3)).toBe(0);
    expect(columnAt(150, 0, 300, 3)).toBe(1);
    expect(columnAt(299, 0, 300, 3)).toBe(2);
    expect(columnAt(-50, 0, 300, 3)).toBe(0);
    expect(columnAt(900, 0, 300, 3)).toBe(2);
  });

  it('covers every slot a press-drag crosses', () => {
    expect(slotRange(600, 660)).toEqual({ from: 600, to: 675 });
    expect(slotRange(660, 600)).toEqual({ from: 600, to: 675 });
  });

  it('reports a clash with a visit or time off, ignoring itself and cancelled visits', () => {
    const appts = [
      { id: 'a', start: 600, end: 645, name: 'Amit Joshi' },
      { id: 'b', start: 660, end: 705, status: 'cancelled', name: 'Cancelled' },
    ];
    const off = [{ start: 720, end: 780 }];
    expect(clashFor({ id: 'x', start: 615, end: 660 }, appts, off)).toEqual({
      kind: 'appointment',
      name: 'Amit Joshi',
    });
    expect(clashFor({ id: 'a', start: 615, end: 660 }, appts, off)).toBeNull();
    expect(clashFor({ id: 'x', start: 660, end: 705 }, appts, off)).toBeNull();
    expect(clashFor({ id: 'x', start: 700, end: 745 }, appts, off)).toEqual({ kind: 'time-off' });
    expect(clashFor({ id: 'x', start: 645, end: 690 }, appts, off)).toBeNull();
  });

  it('checks working hours', () => {
    expect(withinHours(600, 645, [[540, 780]])).toBe(true);
    expect(withinHours(760, 805, [[540, 780]])).toBe(false);
  });
});

describe('swipe release rules', () => {
  it('commits past 40% or on a quick flick past 20%', () => {
    expect(swipeOutcome(130, 0, 300)).toBe('right');
    expect(swipeOutcome(-130, 0, 300)).toBe('left');
    expect(swipeOutcome(100, 0, 300)).toBeNull();
    expect(swipeOutcome(-70, -900, 300)).toBe('left');
    expect(swipeOutcome(50, 900, 300)).toBeNull();
  });

  it('rests open past half the actions or on a flick', () => {
    expect(revealOpens(-80, 0, 152)).toBe(true);
    expect(revealOpens(-60, 0, 152)).toBe(false);
    expect(revealOpens(-20, -500, 152)).toBe(true);
  });
});

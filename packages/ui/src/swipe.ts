/* Pure release rules for swipes (D-059), unit-tested. */

/** Which way a release commits: past 40% of the width, or a quick flick past 20%. */
export function swipeOutcome(offset: number, velocity: number, width: number) {
  const far = Math.abs(offset) > width * 0.4;
  const flick = Math.abs(offset) > width * 0.2 && Math.abs(velocity) > 600;
  if (!far && !flick) return null;
  return offset > 0 ? ('right' as const) : ('left' as const);
}

/** Whether a left swipe should rest open on its actions. */
export const revealOpens = (offset: number, velocity: number, width: number) =>
  offset < -width / 2 || (offset < -16 && velocity < -400);

/*
 * Settlement beam (D-059): partners sit along a beam by what they owe (right) or are owed
 * (left); the beam tilts with how much money still has to move, level when everyone is even.
 */

/** Degrees of tilt at or above ₹50,000 to move. */
export const MAX_TILT = 8;
const FULL_TILT_PAISE = 5_000_000;

export interface BeamPartner {
  name: string;
  balancePaise: number;
}

export function beamTilt(toMovePaise: number) {
  if (toMovePaise <= 0) return 0;
  return Math.round(MAX_TILT * Math.min(1, toMovePaise / FULL_TILT_PAISE) * 10) / 10;
}

/** Position of each partner from −1 (most owed) to 1 (owes most); 0 when even. */
export function beamPositions(partners: BeamPartner[]) {
  const max = Math.max(0, ...partners.map((p) => Math.abs(p.balancePaise)));
  return partners.map((p) => ({ ...p, at: max ? p.balancePaise / max : 0 }));
}

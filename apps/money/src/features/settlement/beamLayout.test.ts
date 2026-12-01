import { describe, expect, it } from 'vitest';
import { MAX_TILT, beamPositions, beamTilt } from './beamLayout';

describe('settlement beam', () => {
  it('is level when nothing has to move and tilts up to the cap', () => {
    expect(beamTilt(0)).toBe(0);
    expect(beamTilt(1_250_000)).toBe(2);
    expect(beamTilt(5_000_000)).toBe(MAX_TILT);
    expect(beamTilt(90_000_000)).toBe(MAX_TILT);
  });

  it('places partners by balance, owing on the right', () => {
    const at = beamPositions([
      { name: 'Sameer', balancePaise: 30_000 },
      { name: 'Anjali', balancePaise: -60_000 },
      { name: 'RP', balancePaise: 0 },
    ]).map((p) => p.at);
    expect(at).toEqual([0.5, -1, 0]);
    expect(beamPositions([{ name: 'A', balancePaise: 0 }])[0]!.at).toBe(0);
  });
});

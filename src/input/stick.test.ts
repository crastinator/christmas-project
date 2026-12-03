import { describe, expect, it } from 'vitest';
import { STICK_DEAD_ZONE, clampToRadius, stickAxes } from './stick';

describe('stickAxes', () => {
  it('is idle inside the dead zone', () => {
    expect(stickAxes(0, 0, 60)).toEqual({ x: 0, y: 0 });
    expect(stickAxes(60 * STICK_DEAD_ZONE * 0.9, 0, 60)).toEqual({ x: 0, y: 0 });
  });

  it('maps screen down to axis down and saturates at the radius', () => {
    const up = stickAxes(0, -60, 60);
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(1);
    const far = stickAxes(300, 0, 60);
    expect(far).toEqual({ x: 1, y: -0 });
  });

  it('is analog between the dead zone and the radius', () => {
    const a = stickAxes(0, 30, 60);
    expect(a.y).toBeLessThan(0);
    expect(a.y).toBeGreaterThan(-1);
    const diag = stickAxes(100, 100, 60);
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1);
  });
});

describe('clampToRadius', () => {
  it('keeps short offsets and clamps long ones', () => {
    expect(clampToRadius(3, 4, 10)).toEqual({ x: 3, y: 4 });
    const c = clampToRadius(30, 40, 10);
    expect(c.x).toBeCloseTo(6);
    expect(c.y).toBeCloseTo(8);
  });
});

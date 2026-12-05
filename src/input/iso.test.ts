import { describe, expect, it } from 'vitest';
import { isoAzimuth, mirrorScreenX, screenToWorld } from './iso';

describe('screenToWorld', () => {
  it('maps "up" to the direction the camera looks', () => {
    const a = isoAzimuth(0);
    const camDir = { x: -Math.sin(a), z: -Math.cos(a) };
    const up = screenToWorld(0, 1, a);
    expect(up.x).toBeCloseTo(camDir.x, 9);
    expect(up.z).toBeCloseTo(camDir.z, 9);
  });

  it('keeps diagonal input at unit length', () => {
    const d = screenToWorld(1, 1, isoAzimuth(1));
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1, 9);
  });

  it('"right" is perpendicular to "up"', () => {
    const a = isoAzimuth(2);
    const up = screenToWorld(0, 1, a);
    const right = screenToWorld(1, 0, a);
    expect(up.x * right.x + up.z * right.z).toBeCloseTo(0, 9);
  });
});

describe('mirrorScreenX', () => {
  it('swaps screen left and right and keeps up/down for every camera step', () => {
    for (let step = 0; step < 4; step++) {
      const a = isoAzimuth(step);
      for (const [ax, ay] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [0.6, 0.8],
      ] as const) {
        const d = screenToWorld(ax, ay, a);
        const want = screenToWorld(-ax, ay, a);
        const got = mirrorScreenX(d.x, d.z, a);
        expect(got.x).toBeCloseTo(want.x, 9);
        expect(got.z).toBeCloseTo(want.z, 9);
      }
    }
  });
});

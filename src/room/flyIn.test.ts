import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createFlyInPath, easeInOutCubic } from './flyIn';

const start = { position: new Vector3(0.5, 1.6, 2.3), target: new Vector3(-0.3, 1, -1.5), fov: 50 };
const globe = new Vector3(-0.72, 1.2, -2.1);
const R = 0.21;

describe('fly-in path', () => {
  it('starts exactly at the room shot', () => {
    const p = createFlyInPath(start, globe, R).pose(0);
    expect(p.position.distanceTo(start.position)).toBeLessThan(1e-9);
    expect(p.target.distanceTo(start.target)).toBeLessThan(1e-9);
    expect(p.fov).toBe(50);
  });

  it('ends inside the glass, looking at the globe centre', () => {
    const p = createFlyInPath(start, globe, R).pose(1);
    expect(p.position.distanceTo(globe)).toBeLessThan(R);
    expect(p.target.distanceTo(globe)).toBeLessThan(1e-9);
    expect(p.fov).toBeLessThan(50);
  });

  it('only gets closer to the globe during the dolly and clamps out-of-range progress', () => {
    const path = createFlyInPath(start, globe, R);
    let prev = Infinity;
    for (let i = 60; i <= 100; i++) {
      const d = path.pose(i / 100).position.distanceTo(globe);
      expect(d).toBeLessThanOrEqual(prev + 1e-9);
      prev = d;
    }
    expect(path.pose(2).position.distanceTo(path.pose(1).position)).toBeLessThan(1e-9);
    expect(path.pose(-1).position.distanceTo(start.position)).toBeLessThan(1e-9);
  });

  it('covers the screen with snow before the scene switch', () => {
    const path = createFlyInPath(start, globe, R);
    expect(path.curtain(0)).toBe(0);
    expect(path.curtain(0.3)).toBe(0);
    expect(path.curtain(1)).toBe(1);
    expect(path.curtain(0.7)).toBeGreaterThan(0);
    expect(path.curtain(0.7)).toBeLessThan(1);
  });

  it('eases symmetrically', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
  });
});

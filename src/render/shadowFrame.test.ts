import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SHADOW_MAX_HALF, shadowHalfSize, snapToTexel } from './shadowFrame';

const ELEVATION = Math.atan(1 / Math.SQRT2);

describe('shadowHalfSize', () => {
  it('covers the visible ground diagonal plus a margin', () => {
    const w = 16.9;
    const h = 9.5;
    const half = shadowHalfSize(w, h, ELEVATION);
    expect(half).toBeGreaterThanOrEqual(Math.hypot(w, h / Math.sin(ELEVATION)) / 2);
    expect(half).toBeLessThan(SHADOW_MAX_HALF);
  });

  it('never grows past the whole-globe box', () => {
    expect(shadowHalfSize(80, 60, ELEVATION)).toBe(SHADOW_MAX_HALF);
  });

  it('moves in half-metre steps', () => {
    const half = shadowHalfSize(10.1, 6.3, ELEVATION);
    expect(half * 2).toBe(Math.round(half * 2));
  });
});

describe('snapToTexel', () => {
  const dir = new THREE.Vector3(-12, 22, 8).normalize();

  it('keeps the point on the same light ray depth and within half a texel', () => {
    const p = new THREE.Vector3(3.37, 0, -2.11);
    const out = snapToTexel(p, dir, 0.25, new THREE.Vector3());
    expect(out.dot(dir)).toBeCloseTo(p.dot(dir), 6);
    expect(out.distanceTo(p)).toBeLessThanOrEqual(Math.SQRT1_2 * 0.25 + 1e-9);
  });

  it('lands on the same texel for points inside one texel (only depth along the ray differs)', () => {
    const a = snapToTexel(new THREE.Vector3(1.01, 0, 1), dir, 1, new THREE.Vector3());
    const b = snapToTexel(new THREE.Vector3(1.02, 0, 1), dir, 1, new THREE.Vector3());
    const diff = b.sub(a);
    const across = diff.addScaledVector(dir, -diff.dot(dir));
    expect(across.length()).toBeLessThan(1e-9);
  });
});

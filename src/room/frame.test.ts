import { describe, expect, it } from 'vitest';
import { insetView, nearbyTouchHit } from './frame';

describe('nearbyTouchHit', () => {
  it('uses the nearer target even when it is opposite the first compass direction', () => {
    const hit = nearbyTouchHit(0, 0, 400, 800, (x, y) => {
      if (Math.abs(y) > 0.005) return null;
      if (x < -0.015) return 'near-left';
      if (x >= 0.04) return 'far-right';
      return null;
    });
    expect(hit).toBe('near-left');
  });

  it('scales the radius in CSS pixels and does not probe off-screen', () => {
    expect(nearbyTouchHit(0, 0, 400, 800, (_, y) => (y >= 0.039 ? 'above' : null))).toBe('above');
    expect(nearbyTouchHit(0, 0, 400, 800, (_, y) => (y > 0.041 ? 'too-far' : null))).toBeNull();
    expect(nearbyTouchHit(1, 0, 400, 800, (x) => (x > 1 ? 'off-screen' : null))).toBeNull();
  });
});

describe('insetView', () => {
  it('keeps pixels square: visible frustum width / pixel width equals height ratio', () => {
    const w = 1600;
    const h = 900;
    const v = insetView(w, h, 400);
    // Three.js shows the slice [offsetX, offsetX + w] of a frustum whose width is aspect * height.
    const visibleFrustumWidth = v.aspect * (w / v.fullWidth);
    expect(visibleFrustumWidth / w).toBeCloseTo(1 / h);
    expect(v.offsetX).toBe(400);
  });

  it('is the plain screen aspect without an inset and ignores negative insets', () => {
    expect(insetView(1280, 720, 0).aspect).toBeCloseTo(1280 / 720);
    expect(insetView(1280, 720, -50).offsetX).toBe(0);
  });
});

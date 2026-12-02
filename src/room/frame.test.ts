import { describe, expect, it } from 'vitest';
import { insetView } from './frame';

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

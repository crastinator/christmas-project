import { describe, expect, it } from 'vitest';
import { orthoViewHeight } from './viewSize';

describe('orthoViewHeight', () => {
  it('keeps the base height on landscape screens', () => {
    expect(orthoViewHeight(15, 16 / 9)).toBe(15);
    expect(orthoViewHeight(15, 1)).toBe(15);
  });

  it('zooms out on portrait screens, so the visible width grows, within a limit', () => {
    const aspect = 412 / 915;
    const h = orthoViewHeight(15, aspect);
    expect(h).toBeGreaterThan(15);
    expect(h * aspect).toBeGreaterThan(15 * aspect);
    expect(orthoViewHeight(15, 0.1)).toBeCloseTo(24);
  });
});

import { describe, expect, it } from 'vitest';
import { MIN_VISIBILITY, screenDim } from './screenDim';

describe('screenDim', () => {
  it('is clear at full visibility and follows lower values', () => {
    expect(screenDim(1)).toBe(0);
    expect(screenDim(0.6)).toBeCloseTo(0.4, 12);
  });

  it('never goes fully black, even when visibility drops to 0 or below', () => {
    expect(screenDim(0)).toBe(1 - MIN_VISIBILITY);
    expect(screenDim(-3)).toBe(1 - MIN_VISIBILITY);
    expect(1 - MIN_VISIBILITY).toBeLessThan(1);
  });

  it('ignores values above 1 and broken numbers', () => {
    expect(screenDim(2)).toBe(0);
    expect(screenDim(Number.NaN)).toBe(0);
  });
});

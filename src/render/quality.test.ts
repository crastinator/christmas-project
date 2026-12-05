import { describe, expect, it } from 'vitest';
import {
  FpsProbe,
  initialQuality,
  isSoftwareRenderer,
  pixelRatioFor,
  QUALITY,
  qualityAfterProbe,
  ResolutionGovernor,
} from './quality';

describe('render quality', () => {
  it('recognises CPU rasterisers (regression: CI menu ran at ~4 fps)', () => {
    expect(
      isSoftwareRenderer(
        'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
      ),
    ).toBe(true);
    expect(isSoftwareRenderer('llvmpipe (LLVM 17.0.6, 256 bits)')).toBe(true);
    expect(isSoftwareRenderer('AMD Radeon Vega 8 Graphics (radeonsi, raven, LLVM 17.0.6)')).toBe(
      false,
    );
    expect(isSoftwareRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)')).toBe(false);
  });

  it('halves the resolution on software GL and caps it at 1.5 otherwise', () => {
    expect(pixelRatioFor(2, true)).toBe(0.5);
    expect(pixelRatioFor(2, false)).toBe(1.5);
    expect(pixelRatioFor(1, false)).toBe(1);
  });
});

describe('graphics profiles', () => {
  it('starts on Medium, Low for CPU rendering', () => {
    expect(initialQuality(false)).toBe('medium');
    expect(initialQuality(true)).toBe('low');
  });

  it('the probe only steps down', () => {
    expect(qualityAfterProbe('high', 58)).toBe('high');
    expect(qualityAfterProbe('high', 40)).toBe('medium');
    expect(qualityAfterProbe('medium', 40)).toBe('medium');
    expect(qualityAfterProbe('medium', 20)).toBe('low');
    expect(qualityAfterProbe('low', 70)).toBe('low');
  });

  it('profiles follow PLAN §9: Low has no post-processing, more snow the higher', () => {
    expect(QUALITY.low.postFx).toBe(false);
    expect(QUALITY.medium.smaa && QUALITY.medium.bloom && QUALITY.medium.vignette).toBe(true);
    expect(QUALITY.low.snow).toBe(1500);
    expect(QUALITY.medium.snow).toBe(4000);
    expect(QUALITY.high.snow).toBe(8000);
    expect(pixelRatioFor(3, false, QUALITY.low.maxPixelRatio)).toBe(1);
  });

  it('the FPS probe skips warm-up frames and reports once', () => {
    const results: number[] = [];
    const probe = new FpsProbe(1, (fps) => results.push(fps), 2);
    for (let i = 0; i < 2; i++) probe.frame(1);
    for (let i = 0; i < 40; i++) probe.frame(1 / 30);
    expect(results).toHaveLength(1);
    expect(results[0]).toBeCloseTo(30, 0);
  });
});

describe('ResolutionGovernor', () => {
  const run = (g: ResolutionGovernor, dt: number, seconds: number): number[] => {
    const changes: number[] = [];
    for (let t = 0; t < seconds; t += dt) {
      const s = g.frame(dt);
      if (s !== null) changes.push(s);
    }
    return changes;
  };
  /** GPU bound: the frame time follows the pixel count, `full` at full resolution. */
  const runGpu = (g: ResolutionGovernor, full: number, seconds: number): number[] => {
    const changes: number[] = [];
    for (let t = 0; t < seconds;) {
      const dt = full * g.scale * g.scale;
      t += dt;
      const s = g.frame(dt);
      if (s !== null) changes.push(s);
    }
    return changes;
  };

  it('keeps full resolution at 60 fps', () => {
    const g = new ResolutionGovernor();
    expect(run(g, 1 / 60, 30)).toEqual([]);
    expect(g.scale).toBe(1);
  });

  it('steps down after 2 s under 45 fps, never below 0.6', () => {
    const g = new ResolutionGovernor();
    const changes = runGpu(g, 1 / 10, 60);
    expect(changes[0]).toBeCloseTo(0.85, 6);
    expect(Math.min(...changes)).toBeGreaterThanOrEqual(0.6);
    expect(g.scale).toBeCloseTo(0.6, 6);
  });

  it('steps back up to exactly 1 after 5 s of fast frames, one step at a time', () => {
    const g = new ResolutionGovernor();
    runGpu(g, 1 / 20, 10);
    expect(g.scale).toBeLessThan(1);
    run(g, 1 / 60, 4);
    const before = g.scale;
    expect(before).toBeLessThan(1);
    run(g, 1 / 60, 60);
    expect(g.scale).toBe(1);
  });

  it('ignores stalls, which the loop delivers clamped to 0.25 s', () => {
    const g = new ResolutionGovernor();
    for (let i = 0; i < 50; i++) {
      expect(g.frame(0.25)).toBeNull();
      run(g, 1 / 60, 0.2);
    }
    expect(g.scale).toBe(1);
  });

  it('keeps full resolution when a lower one does not help (30 Hz cap)', () => {
    const g = new ResolutionGovernor();
    const changes = run(g, 1 / 30, 60);
    expect(changes).toHaveLength(2);
    expect(changes[0]).toBeCloseTo(0.85, 6);
    expect(changes[1]).toBe(1);
    expect(g.scale).toBe(1);
  });

  it('waits longer before retrying a step up that had to be undone', () => {
    const g = new ResolutionGovernor();
    // 40 fps at full resolution, ~55 one step down.
    const changes = runGpu(g, 1 / 40, 120);
    // Retries after 5, 10, 20, 40 s rather than every 7 s (~17 changes).
    expect(changes.length).toBeLessThanOrEqual(9);
    expect(changes.length).toBeGreaterThanOrEqual(5);
  });

  it('reset forgets the cap and the backoff', () => {
    const g = new ResolutionGovernor();
    run(g, 1 / 30, 10);
    expect(g.scale).toBe(1);
    g.reset();
    expect(run(g, 1 / 30, 2.5)).toHaveLength(1);
  });
});

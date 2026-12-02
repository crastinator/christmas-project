import { describe, expect, it } from 'vitest';
import { respawnFlake, stepFlakes, type Flake } from './snow';

const inside = (f: Flake, lim: number): boolean => f.x * f.x + f.y * f.y + f.z * f.z <= lim * lim;

describe('globe snow', () => {
  it('respawns a flake near the rim inside the glass (regression: flakes froze outside)', () => {
    const f = { x: 0.95, y: -0.2, z: 0, speed: 0.1 };
    respawnFlake(f, 1);
    expect(inside(f, 1)).toBe(true);
    expect(f.y).toBeGreaterThan(0);
  });

  it('keeps every flake inside the sphere and moving over a long run', () => {
    const lim = 1;
    const flakes: Flake[] = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = (i % 10) / 10;
      flakes.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, speed: 0.3 + (i % 3) * 0.1 });
    }
    for (let step = 0; step < 6000; step++) stepFlakes(flakes, 1 / 60, lim);
    for (const f of flakes) expect(inside(f, lim)).toBe(true);
    const before = flakes.map((f) => f.y);
    stepFlakes(flakes, 1 / 60, lim);
    flakes.forEach((f, i) => {
      expect(f.y).not.toBe(before[i]);
    });
  });
});

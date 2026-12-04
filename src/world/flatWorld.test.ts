import { describe, expect, it } from 'vitest';
import { createFlatWorld } from './flatWorld';
import { TileFlag } from './grid';

describe('createFlatWorld', () => {
  it('is deterministic per seed', () => {
    const a = createFlatWorld(123);
    const b = createFlatWorld(123);
    expect(Array.from(a.grid.flags)).toEqual(Array.from(b.grid.flags));
    expect(a.houses).toEqual(b.houses);
    expect(a.rocks).toEqual(b.rocks);
  });

  it('has roads, a walkable spawn and protected tiles for every seed', () => {
    for (let seed = 0; seed < 200; seed++) {
      const w = createFlatWorld(seed);
      const roads = w.grid.indices((i) => w.grid.has(i, TileFlag.Road));
      expect(roads.length).toBeGreaterThan(10);
      const spawn = w.grid.worldToIndex(w.spawn.x, w.spawn.z);
      expect(w.grid.has(spawn, TileFlag.Walkable)).toBe(true);
      expect(w.protectedTiles.has(spawn)).toBe(true);
      expect(w.protectedTiles.size).toBe(w.houses.length + 1);
    }
  });

  it('places rocks off the roads, away from houses, spawn and the rim', () => {
    let total = 0;
    for (let seed = 0; seed < 300; seed++) {
      const w = createFlatWorld(seed);
      total += w.rocks.length;
      expect(w.rocks.length).toBeLessThanOrEqual(4);
      for (const r of w.rocks) {
        expect(Math.hypot(r.x, r.z) + r.r).toBeLessThanOrEqual(w.grid.radius - 1.1 + 1e-9);
        expect(Math.hypot(r.x - w.spawn.x, r.z - w.spawn.z)).toBeGreaterThanOrEqual(r.r + 2);
        for (const h of w.houses) expect(Math.hypot(r.x - h.x, r.z - h.z)).toBeGreaterThan(r.r + 2);
        for (const i of w.grid.indices((t) => w.grid.has(t, TileFlag.Road))) {
          const p = w.grid.pos(i);
          const c = w.grid.tileCenter(p.x, p.z);
          expect(Math.hypot(c.x - r.x, c.z - r.z)).toBeGreaterThanOrEqual(r.r + 1.2);
        }
        expect(w.obstacles).toContainEqual({ x: r.x, z: r.z, r: r.r });
      }
    }
    expect(total / 300).toBeGreaterThan(2.5);
  });

  it('maps world positions to tiles and back', () => {
    const w = createFlatWorld(1);
    const t = w.grid.worldToTile(3.2, -4.6);
    expect(t).not.toBeNull();
    if (!t) return;
    expect(w.grid.tileCenter(t.x, t.z)).toEqual({ x: 3, z: -5 });
    expect(w.grid.worldToTile(100, 0)).toBeNull();
  });
});

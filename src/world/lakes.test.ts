import { describe, expect, it } from 'vitest';
import { worldHash } from './shared';
import { TileFlag } from './grid';
import { fixedLakes, generateLakes, LAKES, LAKES_RADIUS, validateLakes } from './lakes';
import type { LakeSites, Point, WorldData } from './types';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 31 + 5);

function lakesOf(w: WorldData): LakeSites {
  if (!w.lakes) throw new Error('world has no lakes');
  return w.lakes;
}

const L_spots = (w: WorldData, lake: number): number =>
  lakesOf(w).blockSpots.filter((s) => s.lake === lake).length;
const tileAt = (w: WorldData, p: Point): number => w.grid.worldToIndex(p.x, p.z);
const slippery = (w: WorldData, p: Point): boolean => w.grid.has(tileAt(w, p), TileFlag.Slippery);

describe('generateLakes', () => {
  it('is deterministic per seed', () => {
    for (const seed of [0, 7, 12345]) {
      expect(worldHash(generateLakes({ seed }))).toBe(worldHash(generateLakes({ seed })));
    }
    expect(worldHash(generateLakes({ seed: 1 }))).not.toBe(worldHash(generateLakes({ seed: 2 })));
  });

  it('gives a valid lakes world for 300 seeds without falling back', () => {
    let fallbacks = 0;
    for (const seed of SEEDS) {
      const w = generateLakes({ seed });
      if (w.fallback) fallbacks++;
      expect(w.theme).toBe('lakes');
      expect(w.grid.radius).toBe(LAKES_RADIUS);
      expect(w.sites).toBeNull();
      expect(validateLakes({ ...w, lakes: lakesOf(w) })).toBe(true);
    }
    expect(fallbacks).toBe(0);
  }, 60_000);

  it('has one big lake and two small ones, all slippery ice', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const w = generateLakes({ seed });
      const { lakes } = lakesOf(w);
      expect(lakes).toHaveLength(3);
      const [big, ...small] = lakes;
      for (const s of small) expect(s.r).toBeLessThan(big?.r ?? 0);
      for (const lake of lakes) {
        expect(lake.tiles.length).toBeGreaterThan(8);
        for (const i of lake.tiles) {
          expect(w.grid.has(i, TileFlag.Slippery)).toBe(true);
          expect(w.grid.has(i, TileFlag.Walkable)).toBe(true);
        }
      }
    }
  });

  it('puts three blocks of different colours on the ice of the small lakes', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const w = generateLakes({ seed });
      const { blocks, lakes } = lakesOf(w);
      expect(blocks).toHaveLength(3);
      expect(new Set(blocks.map((b) => b.color)).size).toBe(3);
      for (const b of blocks) {
        expect(slippery(w, b)).toBe(true);
        expect(lakes[0]?.tiles).not.toContain(tileAt(w, b));
        expect(w.obstacles).toContain(b);
        expect(L_spots(w, b.lake)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('lays the five star points and the letter on the big lake', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const w = generateLakes({ seed });
      const L = lakesOf(w);
      const big = L.lakes[0];
      expect(L.star.points).toHaveLength(5);
      for (const p of L.star.points) {
        expect(big?.tiles).toContain(tileAt(w, p));
        expect(Math.hypot(p.x - L.star.x, p.z - L.star.z)).toBeCloseTo(LAKES.starRadius, 9);
        expect(w.protectedTiles.has(tileAt(w, p))).toBe(true);
      }
      expect(L.letterTiles).toContain(tileAt(w, L.letter));
      for (const i of L.letterTiles) expect(big?.tiles).toContain(i);
    }
  });

  it('starts the elf on snow by the shelter and the fire', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const w = generateLakes({ seed });
      const L = lakesOf(w);
      const i = tileAt(w, w.spawn);
      expect(w.grid.has(i, TileFlag.Walkable)).toBe(true);
      expect(w.grid.has(i, TileFlag.Slippery)).toBe(false);
      expect(w.protectedTiles.has(i)).toBe(true);
      expect(Math.hypot(L.fire.x - w.spawn.x, L.fire.z - w.spawn.z)).toBeLessThan(2);
      expect(Math.hypot(L.shelter.x - w.spawn.x, L.shelter.z - w.spawn.z)).toBeLessThan(2);
      for (const o of w.obstacles) {
        expect(Math.hypot(o.x - w.spawn.x, o.z - w.spawn.z)).toBeGreaterThan(o.r + 0.35);
      }
    }
  });

  it('has paths on the snow (trukdžiai #1 and #4 put drifts and signs on them)', () => {
    for (const seed of SEEDS) {
      const w = generateLakes({ seed });
      const roads = w.grid.indices((i) => w.grid.has(i, TileFlag.Road));
      expect(roads.length).toBeGreaterThanOrEqual(6);
      for (const i of roads) {
        expect(w.grid.has(i, TileFlag.Walkable)).toBe(true);
        expect(w.grid.has(i, TileFlag.Ice)).toBe(false);
      }
      const far = roads.filter((i) => {
        const p = w.grid.pos(i);
        const c = w.grid.tileCenter(p.x, p.z);
        return Math.hypot(c.x - w.spawn.x, c.z - w.spawn.z) >= 4;
      });
      expect(far.length).toBeGreaterThanOrEqual(3);
    }
  }, 60_000);

  it('always has at least two rocks on the snow with open floor around them', () => {
    for (const seed of SEEDS) {
      const w = generateLakes({ seed });
      expect(w.rocks.length).toBeGreaterThanOrEqual(2);
      for (const r of w.rocks) {
        expect(w.obstacles).toContainEqual({ x: r.x, z: r.z, r: r.r });
        expect(w.grid.has(tileAt(w, r), TileFlag.Ice)).toBe(false);
      }
    }
  }, 60_000);

  it('uses the fixed globe size even if an old caller supplies a smaller radius', () => {
    const options = { seed: 0, radius: 5 };
    const w = generateLakes(options);
    expect(w.grid.radius).toBe(LAKES_RADIUS);
    expect(validateLakes({ ...w, lakes: lakesOf(w) })).toBe(true);
  });

  it('the hand-made layout is valid', () => {
    const w = fixedLakes(99);
    expect(w.grid.radius).toBe(LAKES_RADIUS);
    expect(w.fallback).toBe(true);
    expect(w.seed).toBe(99);
    expect(validateLakes({ ...w, lakes: lakesOf(w) })).toBe(true);
  });
});

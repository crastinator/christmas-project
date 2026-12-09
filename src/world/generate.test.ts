import { describe, expect, it, vi } from 'vitest';
import { TileFlag } from './grid';
import { fixedWorld, generateWorld, SPAWN, validate, type WorldGenHook } from './generate';
import { worldHash } from './shared';
import { VILLAGE } from './templates';
import type { GoalSites, WorldData } from './types';

function sitesOf(w: WorldData): GoalSites {
  if (!w.sites) throw new Error('world has no goal sites');
  return w.sites;
}

const SEEDS = Array.from({ length: 500 }, (_, i) => i);

describe('generateWorld', () => {
  it('is deterministic per seed', () => {
    for (const seed of [0, 7, 42, 12345]) {
      expect(worldHash(generateWorld({ seed }))).toBe(worldHash(generateWorld({ seed })));
    }
    expect(worldHash(generateWorld({ seed: 1 }))).not.toBe(worldHash(generateWorld({ seed: 2 })));
  });

  it('gives a valid world for 500 seeds without falling back', () => {
    let fallbacks = 0;
    for (const seed of SEEDS) {
      const w = generateWorld({ seed });
      if (w.fallback) fallbacks++;
      expect(w.sites).not.toBeNull();
      expect(validate({ ...w, sites: sitesOf(w) })).toBe(true);
    }
    expect(fallbacks).toBe(0);
  }, 60_000);

  it('always has at least two rocks with open floor around them', () => {
    for (const seed of SEEDS) {
      const w = generateWorld({ seed });
      expect(w.rocks.length).toBeGreaterThanOrEqual(2);
      for (const r of w.rocks) {
        expect(w.obstacles).toContainEqual({ x: r.x, z: r.z, r: r.r });
        expect(w.grid.has(w.grid.worldToIndex(r.x, r.z), TileFlag.Walkable)).toBe(true);
      }
    }
  }, 60_000);

  it('starts the elf on the open plaza by the tree', () => {
    const w = generateWorld({ seed: 3 });
    expect(w.spawn).toEqual(SPAWN);
    const i = w.grid.worldToIndex(SPAWN.x, SPAWN.z);
    expect(w.grid.has(i, TileFlag.Walkable)).toBe(true);
    expect(w.protectedTiles.has(i)).toBe(true);
    for (const o of w.obstacles) {
      if (o.x === 0 && o.z === 0) continue;
      expect(Math.hypot(o.x - SPAWN.x, o.z - SPAWN.z)).toBeGreaterThan(o.r);
    }
    expect(Math.hypot(SPAWN.x, SPAWN.z)).toBeLessThan(VILLAGE.plazaRadius);
  });

  it('places three houses, four lamps, three bells and three presents', () => {
    const w = generateWorld({ seed: 11 });
    expect(w.houses).toHaveLength(3);
    expect(new Set(w.houses.map((h) => h.variant)).size).toBe(3);
    expect(sitesOf(w).lamps).toHaveLength(4);
    expect(sitesOf(w).bells).toHaveLength(3);
    expect(sitesOf(w).presents).toHaveLength(3);
  });

  it('falls back to the hand-made layout when no seed validates', () => {
    const wall: WorldGenHook = {
      ruleId: 'test-wall',
      stage: 'rules',
      apply: (d) => {
        // A ring of rock around the spawn: nothing is reachable.
        d.obstacles.push({ x: SPAWN.x, z: SPAWN.z + 1.5, r: 0.8 });
        for (let a = 0; a < Math.PI * 2; a += 0.2) {
          d.obstacles.push({
            x: SPAWN.x + Math.cos(a) * 1.4,
            z: SPAWN.z + Math.sin(a) * 1.4,
            r: 0.5,
          });
        }
      },
    };
    const w = generateWorld({ seed: 5 }, [wall]);
    expect(w.fallback).toBe(true);
    expect(w.seed).toBe(5);
    expect(worldHash(w)).toBe(worldHash(fixedWorld(5)));
  });

  it('the hand-made fallback validates on its own', () => {
    const w = fixedWorld(99);
    expect(w.fallback).toBe(true);
    expect(validate({ ...w, sites: sitesOf(w) })).toBe(true);
    expect(w.rocks.length).toBeGreaterThanOrEqual(2);
  });

  it('a rule hook sees its own forked rng, in rule-id order', () => {
    const seen: string[] = [];
    const hook = (id: string): WorldGenHook => ({
      ruleId: id,
      stage: 'rules',
      apply: (_d, rng) => {
        seen.push(`${id}:${rng.int(0, 1000)}`);
      },
    });
    generateWorld({ seed: 8 }, [hook('b'), hook('a')]);
    const first = [...seen];
    seen.length = 0;
    generateWorld({ seed: 8 }, [hook('a'), hook('b')]);
    expect(seen).toEqual(first);
    expect(first[0]?.startsWith('a:')).toBe(true);
  });

  it('a rule hook that throws never reaches the caller: the safe world is used', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken: WorldGenHook = {
      ruleId: 'test-broken',
      stage: 'rules',
      apply: (d) => {
        d.obstacles.length = 0;
        throw new Error('half-way');
      },
    };
    const w = generateWorld({ seed: 3 }, [broken]);
    err.mockRestore();
    expect(w.fallback).toBe(true);
    expect(worldHash(w)).toBe(worldHash(fixedWorld(3)));
  });

  it('a globe too small for the templates falls back to a valid size instead of throwing', () => {
    const w = generateWorld({ seed: 1, radius: 5 });
    expect(w.fallback).toBe(true);
    expect(validate({ ...w, sites: sitesOf(w) })).toBe(true);
  });

  it('the world hash changes with a house model', () => {
    const w = generateWorld({ seed: 4 });
    const h = w.houses[0];
    if (!h) throw new Error('no houses');
    const before = worldHash(w);
    h.variant = (h.variant + 1) % 3;
    expect(worldHash(w)).not.toBe(before);
  });

  it('the hay bale in the reindeer pen is solid', () => {
    for (const seed of [0, 7, 42]) {
      const w = generateWorld({ seed });
      const hay = w.props.find((p) => p.kind === 'hay');
      if (!hay) throw new Error('no hay');
      expect(w.obstacles.some((o) => Math.hypot(o.x - hay.x, o.z - hay.z) < 1e-9)).toBe(true);
    }
  });
});

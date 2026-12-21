import { describe, expect, it, vi } from 'vitest';
import { TileFlag } from './grid';
import { fixedWorld, generateWorld, SPAWN, validate, type WorldGenHook } from './generate';
import { worldHash } from './shared';
import { VILLAGE } from './templates';
import type { GoalSites, Obstacle, Point, WorldData } from './types';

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

  it('a wall of forest leaves the glade as the only way to the lone house', () => {
    for (let seed = 0; seed < 100; seed++) {
      const w = generateWorld({ seed });
      const { glade, presentSpots } = sitesOf(w);
      const door = w.houses[glade.house]?.door;
      if (!door) throw new Error('no lone house');
      const near = (at: (p: Point) => boolean): boolean => {
        for (let a = 0; a < 16; a++) {
          for (const r of [0.2, 0.7, 1.35]) {
            const t = (a / 16) * Math.PI * 2;
            if (at({ x: door.x + Math.cos(t) * r, z: door.z + Math.sin(t) * r })) return true;
          }
        }
        return false;
      };
      // Walked in 10 cm steps with the elf's real footprint, not tile by tile.
      const open = walkable(w, []);
      const shut = walkable(w, [...glade.barrier, ...glade.trees]);
      expect(near(open), `seed ${seed} open`).toBe(true);
      expect(near(shut), `seed ${seed} shut`).toBe(false);
      for (const p of presentSpots) {
        const beside = [0, 0.4, -0.4].some((dx) =>
          [0, 0.4, -0.4].some((dz) => shut({ x: p.x + dx, z: p.z + dz })),
        );
        expect(beside, `seed ${seed} present`).toBe(true);
      }
      expect(shut(glade.centre), `seed ${seed} centre`).toBe(true);
    }
  }, 60_000);

  it('keeps the glade clear: only its four spruces will stand there', () => {
    for (let seed = 0; seed < 100; seed++) {
      const w = generateWorld({ seed });
      const { glade } = sitesOf(w);
      for (const spot of [glade.centre, ...glade.trees]) {
        for (const o of w.obstacles) {
          expect(Math.hypot(o.x - spot.x, o.z - spot.z), `seed ${seed}`).toBeGreaterThan(o.r + 0.9);
        }
      }
      // Nor does a forest tree stand between them and the puzzle's camera.
      const out = { x: Math.sin(glade.rotY), z: Math.cos(glade.rotY) };
      for (const spruce of glade.trees) {
        for (const t of w.trees) {
          const ahead = (t.x - spruce.x) * out.x + (t.z - spruce.z) * out.z;
          const aside = (t.x - spruce.x) * out.z - (t.z - spruce.z) * out.x;
          expect(Math.abs(aside) < 0.6 && ahead > 0 && ahead < 2.2, `seed ${seed}`).toBe(false);
        }
      }
    }
  });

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

const ELF = 0.35;

/** Where the elf can walk from the start, tested in 10 cm steps against tile squares and circles. */
function walkable(w: WorldData, extra: readonly Obstacle[]): (p: Point) => boolean {
  const { grid } = w;
  const step = 0.1;
  const half = Math.round(grid.radius / step);
  const n = half * 2 + 1;
  const obstacles = [...w.obstacles, ...extra];
  const free = (x: number, z: number): boolean => {
    if (Math.hypot(x, z) > grid.radius - 0.5) return false;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + ELF - 1e-6)) return false;
    const t = grid.worldToTile(x, z);
    if (!t) return false;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!grid.inGlobe(t.x + dx, t.z + dz)) continue;
        if (grid.has(grid.idx(t.x + dx, t.z + dz), TileFlag.Walkable)) continue;
        const c = grid.tileCenter(t.x + dx, t.z + dz);
        const gx = Math.max(Math.abs(x - c.x) - 0.5, 0);
        const gz = Math.max(Math.abs(z - c.z) - 0.5, 0);
        if (Math.hypot(gx, gz) < ELF - 1e-6) return false;
      }
    }
    return true;
  };
  const at = (v: number): number => Math.round(v / step) + half;
  const seen = new Uint8Array(n * n);
  const start = at(w.spawn.z) * n + at(w.spawn.x);
  const stack = [start];
  seen[start] = 1;
  while (stack.length > 0) {
    const i = stack.pop() ?? 0;
    for (const d of [1, -1, n, -n]) {
      const j = i + d;
      if (j < 0 || j >= seen.length || seen[j]) continue;
      if (!free(((j % n) - half) * step, (Math.floor(j / n) - half) * step)) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return (p) => seen[at(p.z) * n + at(p.x)] === 1;
}

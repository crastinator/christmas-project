import { describe, expect, it } from 'vitest';
import { canReach, passableMask, reachable } from '../nav/reach';
import { CAVE, CAVE_RADIUS, caveReach, fixedCave, generateCave, validateCave } from './cave';
import { TileFlag } from './grid';
import { edgeOpen, heightAt, heightStep } from './height';
import { worldHash } from './shared';
import { themeForGlobe } from './themes';
import type { CaveSites, Point, WorldData } from './types';

const SEEDS = Array.from({ length: 500 }, (_, i) => i * 37 + 11);
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function sitesOf(w: WorldData): CaveSites {
  if (!w.cave) throw new Error('world has no cave');
  return w.cave;
}

const tileAt = (w: WorldData, p: Point): number => w.grid.worldToIndex(p.x, p.z);

/** Reachable from the spawn with extra obstacles, curtain open, fragile ice avoided. */
function reachWith(w: WorldData, extra: { x: number; z: number; r: number }[]): Uint8Array {
  const s = sitesOf(w);
  for (const i of s.curtain) w.grid.setFlag(i, TileFlag.Walkable, true);
  try {
    const passable = passableMask(w.grid, [...w.obstacles, ...extra]);
    for (let i = 0; i < passable.length; i++) if (w.grid.has(i, TileFlag.Fragile)) passable[i] = 0;
    return reachable(w.grid, passable, w.spawn, heightStep(w));
  } finally {
    for (const i of s.curtain) w.grid.setFlag(i, TileFlag.Walkable, false);
  }
}

describe('generateCave', () => {
  it('builds globe 4, and the older globes keep their generators', () => {
    expect(themeForGlobe(1)).toBe('forest');
    expect(themeForGlobe(2)).toBe('lakes');
    expect(themeForGlobe(3)).toBe('bridges');
    expect(themeForGlobe(4)).toBe('cave');
  });

  it('is deterministic per seed', () => {
    for (const seed of [0, 7, 12345]) {
      expect(worldHash(generateCave({ seed }))).toBe(worldHash(generateCave({ seed })));
    }
    expect(worldHash({ ...generateCave({ seed: 3 }), seed: 0 })).not.toBe(
      worldHash({ ...generateCave({ seed: 50 }), seed: 0 }),
    );
  });

  it('gives a valid world for 500 seeds without falling back', () => {
    let fallbacks = 0;
    for (const seed of SEEDS) {
      const w = generateCave({ seed });
      if (w.fallback) fallbacks++;
      expect(w.theme).toBe('cave');
      expect(w.grid.radius).toBe(CAVE_RADIUS);
      expect(validateCave(w), `seed ${seed}`).toBe(true);
    }
    expect(fallbacks).toBe(0);
  }, 60_000);

  it('the fallback layout always validates', () => {
    const w = fixedCave(99);
    expect(w.fallback).toBe(true);
    expect(w.seed).toBe(99);
    expect(validateCave(w)).toBe(true);
    expect(worldHash(w)).toBe(worldHash(fixedCave(99)));
  });

  it('eight narrow ramps climb a level each up the ledge, their sides walls, to the mouth', () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const w = generateCave({ seed });
      const s = sitesOf(w);
      expect(s.ramps).toHaveLength(CAVE.ramps);
      s.ramps.forEach((r, level) => {
        expect(w.levels[r], `seed ${seed}`).toBe(level);
        const open = DIRS.filter(([dx, dz]) => edgeOpen(w, r, dx, dz));
        expect(open.length, `seed ${seed}`).toBe(2);
        const c = w.grid.pos(r);
        const ys = open.map(([dx, dz]) => heightAt(w, ...centreOf(w, c.x + dx, c.z + dz)));
        expect([...ys].sort()).toEqual([level, level + 1]);
      });
      expect(heightAt(w, w.spawn.x, w.spawn.z)).toBe(0);
      expect(heightAt(w, s.mouth.x, s.mouth.z)).toBe(CAVE.ramps);
      expect(s.floor).toBe(CAVE.ramps);
    }
  });

  it('beside a ramp the ledge steps up a rock the elf may hop down but never climb', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const w = generateCave({ seed });
      const h = w.heights;
      if (!h) throw new Error('no heights');
      const steps = w.grid.indices((i) => (h.drops[i] ?? 0) !== 0);
      expect(steps.length, `seed ${seed}`).toBeGreaterThanOrEqual(CAVE.ramps);
      const ramps = new Set(sitesOf(w).ramps);
      for (const i of steps) {
        const p = w.grid.pos(i);
        const down = DIRS.filter(([dx, dz]) => {
          const j = w.grid.idx(p.x + dx, p.z + dz);
          if (ramps.has(j)) return false;
          return edgeOpen(w, i, dx, dz) && (w.levels[j] ?? 0) === (w.levels[i] ?? 0) - 1;
        });
        expect(down.length, `seed ${seed}`).toBeGreaterThan(0);
        for (const [dx, dz] of down) {
          const j = w.grid.idx(p.x + dx, p.z + dz);
          expect(edgeOpen(w, j, -dx, -dz), `seed ${seed}: climbed a step`).toBe(false);
        }
      }
    }
  });

  it('is a tall mountain: the ledge winds round twice, a cliff of four levels between turns', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const w = generateCave({ seed });
      const s = sitesOf(w);
      const h = w.heights;
      if (!h) throw new Error('no heights');
      // Somewhere on every side of the summit the ledge passes twice, one turn over the other.
      let cliffs = 0;
      for (const i of w.grid.indices((j) => w.grid.has(j, TileFlag.Walkable))) {
        const p = w.grid.pos(i);
        for (const [dx, dz] of DIRS) {
          const j = w.grid.idx(p.x + dx, p.z + dz);
          if (!w.grid.has(j, TileFlag.Walkable) || s.interior.includes(j)) continue;
          if ((w.levels[j] ?? 0) - (w.levels[i] ?? 0) >= 3) cliffs++;
        }
      }
      expect(cliffs, `seed ${seed}`).toBeGreaterThan(60);
      // The summit's rock stands well above the hall's vault.
      const top = Math.max(...w.grid.indices().map((i) => h.corners[i * 4] ?? 0));
      expect(top).toBeGreaterThan(s.floor + s.ceiling + 3);
      expect(s.interior.length).toBeGreaterThanOrEqual(30);
    }
  });

  it('asked for the shut cave after the curtain melted, it still shuts it and changes nothing', () => {
    const w = generateCave({ seed: 11 });
    const s = sitesOf(w);
    for (const i of s.curtain) w.grid.setFlag(i, TileFlag.Walkable, true);
    const shut = caveReach(w, false);
    expect(canReach(w.grid, shut, s.table, 2.5)).toBe(false);
    for (const i of s.curtain) expect(w.grid.has(i, TileFlag.Walkable)).toBe(true);
  });

  it('the curtain shuts the cave until it melts; the lantern stands outside it', () => {
    for (const seed of SEEDS.slice(0, 120)) {
      const w = generateCave({ seed });
      const s = sitesOf(w);
      const shut = caveReach(w, false);
      const open = caveReach(w, true);
      expect(w.laterFloor).toEqual(s.curtain);
      for (const i of s.curtain) {
        expect(w.grid.has(i, TileFlag.Walkable)).toBe(false);
        expect(w.grid.has(i, TileFlag.Chasm)).toBe(false);
      }
      expect(canReach(w.grid, shut, s.lantern, CAVE.reach), `seed ${seed}`).toBe(true);
      expect(canReach(w.grid, shut, s.table, 2.5), `seed ${seed}`).toBe(false);
      expect(canReach(w.grid, open, s.table, CAVE.reach), `seed ${seed}`).toBe(true);
      expect(canReach(w.grid, open, s.spruce, CAVE.reach), `seed ${seed}`).toBe(true);
      // The cave is walled in: its floor touches only rock, itself and the curtain.
      const inside = new Set(s.interior);
      for (const i of s.interior) {
        const p = w.grid.pos(i);
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const j = w.grid.idx(p.x + dx, p.z + dz);
          if (inside.has(j) || !w.grid.has(j, TileFlag.Walkable)) continue;
          expect(s.curtain.includes(i), `seed ${seed}`).toBe(true);
          expect(j).toBe(tileAt(w, s.mouth));
        }
      }
    }
  });

  it('fragile ice is only ever a shortcut over a crevasse', () => {
    for (const seed of SEEDS.slice(0, 120)) {
      const w = generateCave({ seed });
      const fragile = w.grid.indices((i) => w.grid.has(i, TileFlag.Fragile));
      expect(fragile.length, `seed ${seed}`).toBeGreaterThan(0);
      const without = caveReach(w, true, false);
      const withIce = caveReach(w, true, true);
      for (const i of w.grid.indices((j) => withIce[j] === 1)) {
        if (w.grid.has(i, TileFlag.Fragile)) continue;
        expect(without[i], `seed ${seed}: tile ${i} only over fragile ice`).toBe(1);
      }
      for (const i of fragile) {
        const p = w.grid.pos(i);
        const holes = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].filter(([dx = 0, dz = 0]) => w.grid.has(w.grid.idx(p.x + dx, p.z + dz), TileFlag.Chasm));
        expect(holes.length, `seed ${seed}`).toBeGreaterThan(0);
      }
    }
  });

  it('every ramp is a real chokepoint and so is the mouth, which is never the only one', () => {
    for (const seed of SEEDS.slice(0, 120)) {
      const w = generateCave({ seed });
      const s = sitesOf(w);
      expect(w.chokepoints.filter((c) => c.kind === 'ramp')).toHaveLength(CAVE.ramps);
      expect(w.chokepoints.filter((c) => c.kind === 'mouth')).toHaveLength(1);
      for (const c of w.chokepoints) {
        const closed = reachWith(w, [{ x: c.x, z: c.z, r: 0.59 }]);
        // The start always stays open, whichever way is shut.
        expect(closed[tileAt(w, w.spawn)], `seed ${seed}`).toBe(1);
        expect(canReach(w.grid, closed, s.table, CAVE.reach), `seed ${seed} ${c.kind}`).toBe(false);
        if (c.kind === 'ramp') {
          expect(canReach(w.grid, closed, s.lantern, CAVE.reach), `seed ${seed}`).toBe(false);
          expect(c.guards).toEqual(['lantern', 'table', 'spruce']);
        } else {
          expect(canReach(w.grid, closed, s.lantern, CAVE.reach + 0.3), `seed ${seed}`).toBe(true);
          expect(c.guards).toEqual(['table', 'spruce']);
        }
      }
    }
  });

  it('a clear start, a walk into the cave, and goal things where the elf can stand', () => {
    for (const seed of SEEDS.slice(0, 120)) {
      const w = generateCave({ seed });
      const s = sitesOf(w);
      const open = caveReach(w, true);
      expect(s.path[0]).toBe(tileAt(w, w.spawn));
      expect(s.interior).toContain(s.path.at(-1));
      expect(s.path.length, `seed ${seed}`).toBeGreaterThan(110);
      for (const i of s.path) expect(open[i]).toBe(1);
      expect(s.items).toHaveLength(3);
      expect(s.straws).toHaveLength(3);
      // Short trips from the cave: the items on the upper turn, the straws a little lower.
      for (const p of s.items)
        expect(heightAt(w, p.x, p.z), `seed ${seed}`).toBeGreaterThanOrEqual(4);
      for (const p of s.straws)
        expect(heightAt(w, p.x, p.z), `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(s.torches).toHaveLength(CAVE.torches);
      for (const t of s.torches) expect(canReach(w.grid, open, t, 1.3), `seed ${seed}`).toBe(true);
      for (const p of [...s.items, ...s.straws, ...s.itemSpots]) {
        const i = tileAt(w, p);
        expect(w.grid.has(i, TileFlag.Fragile) || w.grid.has(i, TileFlag.Slippery)).toBe(false);
        expect(w.protectedTiles.has(i)).toBe(true);
      }
      expect(s.slabSpots).toHaveLength(3);
      // The spawn has solid ground all round: a fall never puts the elf back on the edge.
      const sp = w.grid.pos(tileAt(w, w.spawn));
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = w.grid.idx(sp.x + dx, sp.z + dz);
          expect(w.grid.has(j, TileFlag.Walkable) && !w.grid.has(j, TileFlag.Chasm)).toBe(true);
        }
      }
    }
  });

  it('hangs icicle lips over walkable ground along the ledges and in the cave', () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const w = generateCave({ seed });
      const s = sitesOf(w);
      const ledges = w.overhangs.filter((o) => !s.interior.includes(tileAt(w, o)));
      const ceiling = w.overhangs.filter((o) => s.interior.includes(tileAt(w, o)));
      expect(ledges.length, `seed ${seed}`).toBeGreaterThanOrEqual(6);
      expect(ceiling.length, `seed ${seed}`).toBeGreaterThan(0);
      for (const o of w.overhangs) {
        const i = tileAt(w, o);
        expect(w.grid.has(i, TileFlag.Walkable)).toBe(true);
        expect(w.grid.has(i, TileFlag.Chasm) || w.grid.has(i, TileFlag.Fragile)).toBe(false);
        expect(heightAt(w, o.x, o.z)).toBe(o.ground);
        expect(o.y).toBeGreaterThan(o.ground + 0.5);
        expect(Math.hypot(o.nx, o.nz)).toBeCloseTo(1);
      }
    }
  });

  it('keeps the hall vault icicles off the corridor and the way in', () => {
    for (const seed of SEEDS.slice(0, 120)) {
      const w = generateCave({ seed });
      const s = sitesOf(w);
      const entry = { x: s.summit.x - s.inX * s.hallRadius, z: s.summit.z - s.inZ * s.hallRadius };
      for (const o of w.overhangs.filter((q) => s.interior.includes(tileAt(w, q)))) {
        expect(Math.hypot(o.x - s.summit.x, o.z - s.summit.z), `seed ${seed}`).toBeLessThan(
          s.hallRadius,
        );
        expect(Math.hypot(o.x - entry.x, o.z - entry.z), `seed ${seed}`).toBeGreaterThan(1.5);
      }
    }
  });

  it('protects every tile by a hole', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const w = generateCave({ seed });
      const { grid } = w;
      for (const i of grid.indices((j) => grid.has(j, TileFlag.Walkable))) {
        if (grid.has(i, TileFlag.Chasm)) continue;
        const p = grid.pos(i);
        let edge = grid.has(i, TileFlag.Fragile);
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (grid.has(grid.idx(p.x + dx, p.z + dz), TileFlag.Chasm)) edge = true;
          }
        }
        if (edge) expect(w.protectedTiles.has(i), `seed ${seed}`).toBe(true);
      }
    }
  });
});

function centreOf(w: WorldData, x: number, z: number): [number, number] {
  const c = w.grid.tileCenter(x, z);
  return [c.x, c.z];
}

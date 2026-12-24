import { describe, expect, it } from 'vitest';
import { useAt } from '../../debug/autoplay';
import { HOP_TIME, PLAYER_RADIUS, Simulation } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import type { Point } from '../../world/types';
import {
  FIRST_STORM,
  JUMP_REACH,
  landingSpot,
  MOUND_LIFE,
  MOUND_RADIUS,
  MOUND_TIMES,
  STORM_DIM,
  STORM_TIME,
  moundTile,
  moundTiles,
} from './logic';
import rule from '.';

const ID = rule.id;
const MOUND = `${ID}/mound:`;

function run(globeIndex = 2, seed = 12345): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

const ticks = (s: number): number => Math.round(s * 60);

/** The rule's mounds: its obstacles beyond the world's own. */
function mounds(sim: Simulation, base: number) {
  return sim.world.obstacles.slice(base);
}

const enabledMounds = (sim: Simulation) =>
  [...sim.interactions.all()].filter((it) => it.id.startsWith(MOUND) && it.enabled());

describe('trukdis-08', () => {
  it('a storm starts at 8 s, lasts 14 s and raises its three mounds on the road', () => {
    const sim = run();
    const base = sim.world.obstacles.length;
    const vis = () => sim.stats.get('view.visibility', 1);
    sim.advance(ticks(FIRST_STORM) - 1);
    expect(mounds(sim, base)).toHaveLength(0);
    expect(vis()).toBe(1);
    sim.advance(ticks(1) + 1);
    expect(vis()).toBeCloseTo(1 - STORM_DIM, 9);
    const first = MOUND_TIMES[0] ?? 0;
    sim.advance(ticks(first) - ticks(1) + 1);
    expect(mounds(sim, base)).toHaveLength(1);
    sim.advance(ticks(STORM_TIME - first));
    expect(mounds(sim, base)).toHaveLength(3);
    expect(vis()).toBe(1);
    const { roads } = moundTiles(sim.world);
    for (const m of mounds(sim, base)) {
      expect(m.r).toBe(MOUND_RADIUS);
      const i = sim.world.grid.worldToIndex(m.x, m.z);
      if (roads.length >= 3) expect(sim.world.grid.has(i, TileFlag.Road)).toBe(true);
      expect(sim.world.protectedTiles.has(i)).toBe(false);
    }
  });

  it('no mound rises outside a storm, and each sinks MOUND_LIFE after it rose', () => {
    const sim = run();
    const base = sim.world.obstacles.length;
    const first = MOUND_TIMES[0] ?? 0;
    sim.advance(ticks(FIRST_STORM + first) + 1);
    expect(mounds(sim, base)).toHaveLength(1);
    sim.advance(ticks(MOUND_LIFE) - 2);
    expect(mounds(sim, base).length).toBeGreaterThanOrEqual(1);
    const before = mounds(sim, base)[0];
    sim.advance(2);
    expect(mounds(sim, base)[0]).not.toBe(before);
  });

  it('a mound blocks the way and "Peršokti" carries the elf over it in HOP_TIME', () => {
    const sim = run();
    const base = sim.world.obstacles.length;
    sim.advance(ticks(FIRST_STORM + (MOUND_TIMES[0] ?? 0)) + 1);
    const m = mounds(sim, base)[0];
    if (!m) throw new Error('no mound');
    const item = enabledMounds(sim)[0];
    if (!item) throw new Error('no jump action');
    // Walking straight at it the elf stops at its edge.
    const dir = Math.atan2(m.z, m.x);
    const sx = m.x - Math.cos(dir) * (JUMP_REACH - 0.05);
    const sz = m.z - Math.sin(dir) * (JUMP_REACH - 0.05);
    sim.teleport(sx, sz);
    sim.advance(60, { moveX: Math.cos(dir), moveZ: Math.sin(dir) });
    const gap = Math.hypot(sim.player.x - m.x, sim.player.z - m.z);
    expect(gap).toBeGreaterThanOrEqual(MOUND_RADIUS + PLAYER_RADIUS - 1e-6);
    // One press, then a hop to the far side.
    sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
    expect(sim.hop).not.toBeNull();
    const from = { x: sim.player.x, z: sim.player.z };
    sim.advance(ticks(HOP_TIME));
    expect(sim.hop).toBeNull();
    const after = { x: sim.player.x - m.x, z: sim.player.z - m.z };
    const before = { x: from.x - m.x, z: from.z - m.z };
    // He is now on the other side of the mound: the two sides point (mostly) apart.
    expect(after.x * before.x + after.z * before.z).toBeLessThan(0);
    expect(Math.hypot(after.x, after.z)).toBeGreaterThanOrEqual(MOUND_RADIUS + PLAYER_RADIUS);
  });

  it('every globe gets mound spots and the jump lands on firm ground (100 seeds each)', () => {
    for (const globe of [1, 2, 3, 4]) {
      for (let seed = 0; seed < 100; seed++) {
        const sim = run(globe, seed);
        const spots = moundTiles(sim.world);
        // The bridges' narrow ledges leave the fewest spots; there is always at least one.
        expect(
          spots.roads.length + spots.other.length,
          `globe ${globe} seed ${seed}`,
        ).toBeGreaterThan(0);
      }
    }
    for (const globe of [1, 2, 3, 4]) {
      for (let seed = 0; seed < 10; seed++) {
        const sim = run(globe, seed);
        const base = sim.world.obstacles.length;
        sim.advance(ticks(FIRST_STORM + STORM_TIME));
        const ms = mounds(sim, base);
        expect(ms.length, `globe ${globe} seed ${seed}`).toBeGreaterThan(0);
        for (const it of enabledMounds(sim)) {
          expect(useAt(sim, it.id)).toBe(true);
          sim.advance(ticks(HOP_TIME) + 1);
          expect(sim.fall).toBeNull();
          const i = sim.world.grid.worldToIndex(sim.player.x, sim.player.z);
          expect(sim.world.grid.has(i, TileFlag.Walkable)).toBe(true);
        }
      }
    }
  });

  it('in the cave the mounds rise on the way up or beside it, not off in a corner', () => {
    for (let seed = 0; seed < 30; seed++) {
      const { world } = run(4, seed);
      const { grid, cave } = world;
      if (!cave) throw new Error('no cave');
      const way = cave.path.map((i) => grid.pos(i));
      const { roads } = moundTiles(world);
      expect(roads.length, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      for (const i of roads) {
        const t = grid.pos(i);
        const near = way.some((p) => Math.max(Math.abs(p.x - t.x), Math.abs(p.z - t.z)) <= 1);
        expect(near, `seed ${seed}`).toBe(true);
      }
    }
  });

  it('a jump does not end in a reversed sign while there is another place to land', () => {
    const { world } = run(1);
    const tile = moundTiles(world).roads[0] ?? -1;
    const at = moundTile(world, tile);
    const mound = { ...at, slot: 0, tile, born: 0 };
    const elf = { x: at.x - JUMP_REACH, z: at.z };
    const straight = landingSpot(world, mound, elf);
    if (!straight) throw new Error('no landing');
    const signed = (p: Point) => Math.hypot(p.x - straight.x, p.z - straight.z) < 0.2;
    const other = landingSpot(world, mound, elf, signed);
    expect(other).not.toBeNull();
    expect(other).not.toEqual(straight);
    // Signs all around: then into one, rather than leave him stuck.
    expect(landingSpot(world, mound, elf, () => true)).toEqual(straight);
  });

  it('switching off removes the mounds, their actions, the dim and the hooks', () => {
    const sim = run();
    const base = sim.world.obstacles.length;
    const hooks = sim.tickHookCount();
    sim.advance(ticks(FIRST_STORM + STORM_TIME / 2));
    expect(mounds(sim, base).length).toBeGreaterThan(0);
    sim.rules.deactivate(ID);
    expect(sim.world.obstacles).toHaveLength(base);
    expect(enabledMounds(sim)).toHaveLength(0);
    expect([...sim.interactions.all()].some((it) => it.id.startsWith(MOUND))).toBe(false);
    expect(sim.stats.get('view.visibility', 1)).toBe(1);
    expect(sim.tickHookCount()).toBe(hooks - 1);
    sim.rules.activate(ID);
    expect(mounds(sim, base)).toHaveLength(0);
  });

  it('is deterministic for the same seed', () => {
    const a = run(3, 77);
    const b = run(3, 77);
    for (let i = 0; i < 4000; i++) {
      const input = { moveX: Math.sin(i * 0.01), moveZ: Math.cos(i * 0.013) };
      a.tick(input);
      b.tick(input);
    }
    expect(a.stateHash()).toBe(b.stateHash());
    expect(a.world.obstacles.map((o) => [o.x, o.z])).toEqual(
      b.world.obstacles.map((o) => [o.x, o.z]),
    );
  });
});

import { describe, expect, it } from 'vitest';
import { DT } from '../../core/loop';
import { createRng } from '../../core/rng';
import { MAX_HEARTS, Simulation } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import { heightAt, openFrom } from '../../world/height';
import type { Point, WorldData } from '../../world/types';
import {
  ABOVE_MAX,
  ABOVE_MIN,
  Avalanche,
  BAUBLE_LIFE,
  BAUBLE_RADIUS,
  BAUBLES,
  type Bauble,
  FIRST_AVALANCHE,
  KNOCKBACK,
  MAX_SPEED,
  RELEASE_GAP,
  RESTITUTION,
  SLOPE_PULL,
  WARN_TICKS,
} from './logic';
import rule from '.';

const ID = rule.id;

function run(seed = 12345, globeIndex = 4): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

function world(seed = 12345, globeIndex = 4): WorldData {
  return new Simulation({ seed, globeIndex, rules: [] }).world;
}

const walkable = (w: WorldData, x: number, z: number): boolean => {
  const i = w.grid.worldToIndex(x, z);
  return i >= 0 && w.grid.has(i, TileFlag.Walkable);
};

/** Open ground with walkable tiles all around, so a test bauble rolls freely there. */
function openTile(w: WorldData): Point {
  const { grid } = w;
  for (const i of grid.indices()) {
    const p = grid.tileCenter(i % grid.size, Math.floor(i / grid.size));
    let open = true;
    for (let dx = -2; dx <= 2 && open; dx++) {
      for (let dz = -2; dz <= 2 && open; dz++) open = walkable(w, p.x + dx, p.z + dz);
    }
    if (open && w.obstacles.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > o.r + 2.5)) return p;
  }
  throw new Error('no open ground');
}

/** A tick's roll from tile `a` to `b`: straight across an open edge, or round one open corner. */
function rollsAcross(w: WorldData, a: number, b: number): boolean {
  if (openFrom(w, a, b)) return true;
  const pa = w.grid.pos(a);
  const pb = w.grid.pos(b);
  return [w.grid.idx(pb.x, pa.z), w.grid.idx(pa.x, pb.z)].some(
    (m) => openFrom(w, a, m) && openFrom(w, m, b),
  );
}

const bauble = (at: Point, vx: number, vz: number): Bauble => ({
  id: 99,
  x: at.x,
  z: at.z,
  vx,
  vz,
  age: 0,
  color: 0,
});

describe('trukdis-17 Lavina', () => {
  it('rumbles at 8 s, then six baubles roll from the top of the slope 0.25 s apart', () => {
    const w = world();
    const a = new Avalanche(w, createRng(3));
    const far = { x: 1000, z: 1000 };
    const released: number[] = [];
    for (let tick = 1; tick <= FIRST_AVALANCHE + WARN_TICKS + BAUBLES * RELEASE_GAP; tick++) {
      const out = a.step(far, []);
      if (tick < FIRST_AVALANCHE) expect(a.rumbling).toBe(false);
      if (tick === FIRST_AVALANCHE) expect(a.rumbling).toBe(true);
      for (const b of out.released) {
        released.push(tick);
        expect(walkable(w, b.x, b.z)).toBe(true);
        // An elf off the slope: the avalanche starts at its top.
        expect(a.releaseFrom).toEqual(a.slopeTop);
        expect(a.slopeTop.some((p) => p.x === b.x && p.z === b.z)).toBe(true);
        // Down the slope, within the release fan.
        const down = a.downhill(b.x, b.z);
        expect(b.vx * down.x + b.vz * down.z).toBeGreaterThan(0);
      }
    }
    const first = FIRST_AVALANCHE + WARN_TICKS;
    expect(released).toEqual(Array.from({ length: BAUBLES }, (_, k) => first + k * RELEASE_GAP));
  });

  it('starts 8–14 m up the slope from the elf, never within 3 m of him', () => {
    for (let seed = 0; seed < 20; seed++) {
      const w = world(seed);
      const a = new Avalanche(w, createRng(seed));
      const elf = w.spawn;
      const own = a.slopeSteps(elf.x, elf.z);
      expect(own).toBeGreaterThanOrEqual(0);
      let released = 0;
      for (let tick = 0; tick < FIRST_AVALANCHE + WARN_TICKS + BAUBLES * RELEASE_GAP; tick++) {
        for (const b of a.step(elf, []).released) {
          released++;
          expect(Math.hypot(b.x - elf.x, b.z - elf.z)).toBeGreaterThanOrEqual(3);
          const n = a.slopeSteps(b.x, b.z);
          expect(n - own).toBeGreaterThanOrEqual(ABOVE_MIN);
          expect(n - own).toBeLessThanOrEqual(ABOVE_MAX);
        }
      }
      expect(released, `seed ${seed}`).toBe(BAUBLES);
    }
  });

  it('bounces off a wall: the speed into it comes back at 80 %', () => {
    const w = world();
    const a = new Avalanche(w, createRng(1));
    // Find a walkable tile with a wall right east of it.
    const { grid } = w;
    const at = grid
      .indices((i) => grid.has(i, TileFlag.Walkable))
      .map((i) => grid.tileCenter(i % grid.size, Math.floor(i / grid.size)))
      .find(
        (p) => !walkable(w, p.x + 1, p.z) && walkable(w, p.x, p.z + 1) && walkable(w, p.x, p.z - 1),
      );
    if (!at) throw new Error('no wall');
    const b = bauble({ x: at.x + 0.5 - BAUBLE_RADIUS + 0.01, z: at.z }, 3, 0);
    const down = a.downhill(b.x, b.z);
    a.roll(b, []);
    const vx = 3 + down.x * SLOPE_PULL * DT;
    const vz = down.z * SLOPE_PULL * DT;
    // A bounce turns the reflected velocity but keeps its length.
    expect(Math.hypot(b.vx, b.vz)).toBeCloseTo(Math.hypot(vx * RESTITUTION, vz), 9);
    expect(b.vx).toBeLessThan(0);
  });

  it('bounces off an obstacle to the side and never ends up inside it', () => {
    const w = world();
    const a = new Avalanche(w, createRng(2));
    const at = openTile(w);
    const rock = { x: at.x + 1.2, z: at.z + 0.3, r: 0.4 };
    const b = bauble(at, 4, 0);
    let bounced = false;
    for (let k = 0; k < 40; k++) {
      a.roll(b, [rock]);
      expect(Math.hypot(b.x - rock.x, b.z - rock.z)).toBeGreaterThanOrEqual(
        rock.r + BAUBLE_RADIUS - 1e-9,
      );
      if (b.vx < 0) bounced = true;
    }
    expect(bounced).toBe(true);
    // Struck below its centre, it is thrown off to that side.
    expect(b.z).toBeLessThan(at.z);
  });

  it('rolls only where the elf could walk (no cliffs, no rails), never faster than 4.5 m/s, and breaks after 8 s', () => {
    for (let seed = 0; seed < 10; seed++) {
      const sim = run(seed);
      const far = { x: 1000, z: 1000 };
      const a = new Avalanche(sim.world, createRng(seed));
      const tileOf = new Map<number, number>();
      let broke = 0;
      for (let tick = 0; tick < 60 * 60; tick++) {
        const out = a.step(far, sim.world.obstacles);
        for (const b of a.baubles) {
          expect(walkable(sim.world, b.x, b.z), `seed ${seed}`).toBe(true);
          const from = tileOf.get(b.id);
          const to = sim.world.grid.worldToIndex(b.x, b.z);
          if (from !== undefined)
            expect(rollsAcross(sim.world, from, to), `seed ${seed}`).toBe(true);
          tileOf.set(b.id, to);
          expect(Math.hypot(b.vx, b.vz)).toBeLessThanOrEqual(MAX_SPEED + 1e-9);
        }
        for (const b of out.shattered) expect(b.age).toBe(BAUBLE_LIFE);
        broke += out.shattered.length;
      }
      expect(broke).toBeGreaterThanOrEqual(BAUBLES);
    }
  });

  it('breaks on the elf and throws him 4 m/s its way', () => {
    const w = world();
    const a = new Avalanche(w, createRng(5));
    const at = openTile(w);
    a.baubles.push(bauble({ x: at.x - 0.5, z: at.z }, 3, 0));
    const out = a.step(at, []);
    expect(out.shattered).toHaveLength(1);
    expect(a.baubles).toHaveLength(0);
    const hit = out.hit ?? { vx: 0, vz: 0 };
    expect(Math.hypot(hit.vx, hit.vz)).toBeCloseTo(KNOCKBACK, 9);
    expect(hit.vx).toBeGreaterThan(3.99);
  });

  it('rolls past an elf in the air or on another storey', () => {
    const w = world();
    const at = openTile(w);
    for (const elsewhere of [{ airborne: true }, { y: heightAt(w, at.x, at.z) + 2 }]) {
      const a = new Avalanche(w, createRng(5));
      a.baubles.push(bauble({ x: at.x - 0.5, z: at.z }, 3, 0));
      const out = a.step({ ...at, ...elsewhere }, []);
      expect(out.hit).toBeNull();
      expect(a.baubles).toHaveLength(1);
    }
  });

  it('the globe is solved in the middle of an avalanche: it ends there and then', () => {
    const a = new Avalanche(world(), createRng(4));
    const far = { x: 1000, z: 1000 };
    for (let k = 0; k < FIRST_AVALANCHE + WARN_TICKS + RELEASE_GAP; k++) a.step(far, []);
    const rolling = a.baubles.length;
    expect(rolling).toBeGreaterThan(0);
    expect(a.calm()).toHaveLength(rolling);
    for (let k = 0; k < 60 * 30; k++) {
      expect(a.step(far, []).released).toEqual([]);
      expect(a.rumbling).toBe(false);
    }
    expect(a.baubles).toHaveLength(0);
  });

  /** The rule's own avalanche runs on this fork; a mirror fed the same elf holds the same baubles. */
  const mirror = (sim: Simulation): Avalanche =>
    new Avalanche(sim.world, sim.rng.fork(`rule:${ID}`).fork('avalanche'));

  it('in the game: a bauble that reaches the elf breaks and takes exactly one of three hearts', () => {
    const sim = run();
    const m = mirror(sim);
    const hurt: number[] = [];
    sim.events.on('player:hurt', (e) => hurt.push(e.hearts));
    let target: Bauble | undefined;
    let broke = false;
    for (let tick = 0; tick < FIRST_AVALANCHE + WARN_TICKS + 120 && !broke; tick++) {
      sim.advance(1);
      const out = m.step(sim.player, sim.world.obstacles);
      const first = out.released[0];
      if (!target && first) {
        target = first;
        // Stand a metre ahead of it, in its way.
        const v = Math.hypot(first.vx, first.vz);
        sim.teleport(first.x + first.vx / v, first.z + first.vz / v);
      }
      if (target && out.shattered.some((b) => b.id === target?.id)) broke = true;
    }
    expect(broke).toBe(true);
    sim.advance(1);
    expect(hurt).toEqual([MAX_HEARTS - 1]);
    expect(sim.hearts).toBe(MAX_HEARTS - 1);
  });

  it('stops after the globe is done, and leaves nothing behind when switched off', () => {
    const sim = run();
    const hooks = sim.tickHookCount();
    const listeners = new Simulation({
      seed: 12345,
      globeIndex: 4,
      rules: [],
    }).events.listenerCount();
    sim.advance(FIRST_AVALANCHE + WARN_TICKS + 30);
    sim.rules.deactivate(ID);
    expect(sim.tickHookCount()).toBe(hooks - 1);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.events.listenerCount()).toBe(listeners);

    const calm = new Avalanche(world(), createRng(4));
    calm.calm();
    for (let k = 0; k < FIRST_AVALANCHE + WARN_TICKS + 60; k++) calm.step({ x: 1000, z: 1000 }, []);
    expect(calm.rumbling).toBe(false);
    expect(calm.baubles).toHaveLength(0);
  });

  it('takes the cave from #4: four curses there fit its cap with #17', () => {
    expect(rule.activation).toEqual({ globes: [4] });
  });
});

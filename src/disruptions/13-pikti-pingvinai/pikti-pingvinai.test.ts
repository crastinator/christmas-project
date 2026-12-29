import { describe, expect, it, vi } from 'vitest';
import { createRng } from '../../core/rng';
import { breakBlock, solveAll, solveGoal, useAt, waitForShake } from '../../debug/autoplay';
import { MAX_HEARTS, Simulation } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import { heightAt } from '../../world/height';
import type { Point, WorldData } from '../../world/types';
import {
  ARRIVE_DELAY,
  ARRIVE_GRACE,
  ARRIVE_MAX,
  ARRIVE_POINTS,
  COOLDOWN_TICKS,
  DEEP_PACE,
  Flock,
  giftCost,
  type Hit,
  JOY_TICKS,
  PECK_PUSH,
  PECK_REACH,
  type Penguin,
  PENGUIN_SPEED,
  PENGUINS,
  READY_TICKS,
  SLIDE_LENGTH,
  SLIDE_LOCK,
  SLIDE_PUSH,
  SLIDE_STUN,
  WINDUP_TICKS,
} from './logic';
import rule from '.';

const ID = rule.id;
const GIFT = `${ID}/gift`;

const run = (seed = 12345, globeIndex = 1): Simulation =>
  new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });

const INTERACT = { moveX: 0, moveZ: 0, pressed: new Set(['interact'] as const) };

const giving = (sim: Simulation) => sim.interactions.get(GIFT)?.enabled();

/** Two lamps (6 points each) bring the penguins. */
function attacked(sim: Simulation): void {
  useAt(sim, 'lights/lamp:0');
  sim.advance(ARRIVE_DELAY + 5);
  expect(giving(sim)).toBe(false);
  useAt(sim, 'lights/lamp:1');
  sim.advance(ARRIVE_DELAY + 1);
  expect(sim.goals?.cheer).toBe(12);
  expect(giving(sim)).toBe(true);
}

function hits(sim: Simulation): { tick: number; hearts: number }[] {
  const out: { tick: number; hearts: number }[] = [];
  sim.events.on('player:hurt', (e) => out.push({ tick: sim.clock.tick, hearts: e.hearts }));
  return out;
}

/** A flock that has come out of the snow, `points` gathered. */
function arrived(
  world: WorldData,
  elf: Point & { y: number },
  seed = 1,
  points = 12,
  deep?: (p: Point) => boolean,
): Flock {
  const flock = new Flock(world, createRng(seed), deep);
  flock.points = points;
  for (let i = 0; i < ARRIVE_DELAY; i++) expect(flock.step(elf, world.obstacles)).toBeNull();
  expect(flock.state).toBe('attacking');
  return flock;
}

/** An open run of ice in the lakes: the elf at one end, a penguin `d` metres off at the other. */
function onLake(d: number): {
  world: WorldData;
  elf: Point & { y: number };
  flock: Flock;
  p: Penguin;
} {
  const { world } = new Simulation({ seed: 5, globeIndex: 2, rules: [] });
  const { grid } = world;
  const icy = (x: number, z: number) => {
    const i = grid.worldToIndex(x, z);
    return i >= 0 && grid.has(i, TileFlag.Slippery) && !grid.has(i, TileFlag.Fragile);
  };
  for (const i of grid.indices((k) => grid.has(k, TileFlag.Slippery))) {
    const t = grid.pos(i);
    const elf = { ...grid.tileCenter(t.x, t.z), y: 0 };
    let open = true;
    for (let dx = 0; dx <= d + 1; dx++) {
      for (const dz of [-1, 0, 1]) open &&= icy(elf.x + dx, elf.z + dz);
    }
    if (!open) continue;
    const flock = arrived(world, elf);
    const p = flock.penguins[0];
    if (!p) break;
    flock.penguins.length = 1;
    for (let k = 0; k < ARRIVE_GRACE; k++) flock.step(elf, []);
    Object.assign(p, {
      x: elf.x + d,
      z: elf.z,
      prevX: elf.x + d,
      prevZ: elf.z,
      mode: 'walk',
      t: 0,
    });
    return { world, elf, flock, p };
  }
  throw new Error('no open ice');
}

describe('trukdis-13 Pikti pingvinai', () => {
  it('a gift costs a quarter of the points, rounded up: a part, never all of them', () => {
    expect([10, 11, 12, 13, 100].map(giftCost)).toEqual([3, 3, 3, 4, 25]);
    for (let n = ARRIVE_POINTS; n < 200; n++) expect(giftCost(n)).toBeLessThan(n);
  });

  it('attack until the elf gives the gift: a heart at most every 3.5 s, then never again', () => {
    const sim = run();
    const hurt = hits(sim);
    attacked(sim);
    for (let i = 0; i < 60 * 30 && hurt.length < 2; i++) sim.advance(1);
    expect(hurt.map((h) => h.hearts)).toEqual([MAX_HEARTS - 1, MAX_HEARTS - 2]);
    const gap = (hurt[1]?.tick ?? 0) - (hurt[0]?.tick ?? 0);
    expect(gap).toBeGreaterThanOrEqual(COOLDOWN_TICKS + WINDUP_TICKS);

    for (let i = 0; i < 240 && sim.focus?.id !== GIFT; i++) sim.advance(1);
    expect(sim.focus?.verb).toBe('act.gift');
    sim.tick(INTERACT);
    expect(giving(sim)).toBe(false);
    sim.advance(60 * 60);
    expect(hurt).toHaveLength(2);
    // The gift is points on the penguins' side only: the Grinch's meter keeps its count.
    expect(sim.goals?.cheer).toBe(12);
  });

  it('the gift takes exactly 3 of 12 points, and only once', () => {
    const { world } = run();
    const early = new Flock(world, createRng(1));
    early.points = 12;
    early.give();
    expect(early.points).toBe(12);
    const flock = arrived(world, { ...world.spawn, y: 0 });
    flock.give();
    flock.give();
    expect([flock.points, flock.given, flock.state]).toEqual([9, 3, 'friends']);
  });

  it('a penguin leans back exactly 30 ticks, then pecks and shoves 4 m/s; stepping away saves the elf', () => {
    const { world } = run();
    const elf = { ...world.spawn, y: 0 };
    const flock = arrived(world, elf);
    let wound = 0;
    let hit: Hit | null = null;
    for (let i = 0; i < 60 * 20 && !hit; i++) {
      hit = flock.step(elf, world.obstacles);
      if (flock.winding) wound++;
    }
    expect(wound).toBe(WINDUP_TICKS - 1);
    expect(hit?.kind).toBe('peck');
    expect(Math.hypot(hit?.vx ?? 0, hit?.vz ?? 0)).toBeCloseTo(PECK_PUSH, 9);

    for (let i = 0; i < COOLDOWN_TICKS + WINDUP_TICKS - 1; i++) {
      expect(flock.step(elf, world.obstacles)).toBeNull();
    }
    expect(flock.winding).not.toBeNull();
    const p = flock.penguins[flock.nearest(elf)] ?? elf;
    const away = { x: p.x + PECK_REACH + 0.1, z: p.z, y: 0 };
    expect(flock.step(away, world.obstacles)).toBeNull();
  });

  it('on ice one aims exactly 36 ticks, then slides into the elf at 5 m/s, only once', () => {
    const { elf, flock, p } = onLake(4);
    let ready = 0;
    let hit: Hit | null = null;
    for (let i = 0; i < 300 && !hit; i++) {
      hit = flock.step(elf, []);
      if (p.mode === 'ready') ready++;
    }
    expect(ready).toBe(READY_TICKS);
    expect(hit?.kind).toBe('slide');
    expect(hit?.vx).toBeCloseTo(-SLIDE_PUSH, 9);
    // Nobody attacks for 3 s after it has come to rest.
    for (let i = 0; i < COOLDOWN_TICKS; i++) expect(flock.step(elf, [])).toBeNull();
  });

  it('a slide never turns: a step aside after the aim has locked saves the elf', () => {
    const { elf, flock, p } = onLake(4);
    for (let i = 0; i < 300 && !(p.mode === 'ready' && p.t > READY_TICKS - SLIDE_LOCK); i++) {
      flock.step(elf, []);
    }
    const dir = [p.dirX, p.dirZ];
    const aside = { ...elf, z: elf.z + 1 };
    for (let i = 0; i < 120 && p.mode !== 'rise'; i++) {
      expect(flock.step(aside, [])).toBeNull();
      expect([p.dirX, p.dirZ]).toEqual(dir);
    }
    expect(p.mode).toBe('rise');
  });

  it('the red lane marks the whole slide: past its end nobody is hit', () => {
    const { elf, flock, p } = onLake(5);
    vi.spyOn(flock as unknown as { onIce(p: Point): boolean }, 'onIce').mockReturnValue(true);
    for (let i = 0; i < 300 && p.mode !== 'slide'; i++) flock.step(elf, []);
    expect(p.mode).toBe('slide');
    const from = { x: p.x, z: p.z };
    let reach = 0;
    for (; p.mode === 'slide'; reach = Math.hypot(p.x - from.x, p.z - from.z)) {
      const past = {
        x: from.x + p.dirX * (SLIDE_LENGTH + 0.01),
        z: from.z + p.dirZ * (SLIDE_LENGTH + 0.01),
        y: 0,
      };
      expect(flock.step(past, [])).toBeNull();
    }
    // It does go that far: the lane does not cry wolf either.
    expect(reach).toBeGreaterThan(SLIDE_LENGTH - 0.72 - 0.15);
  });

  it('deep snow under the elf or under them halves their speed, so he still gets away', () => {
    const { world } = run();
    const elf = { ...world.spawn, y: heightAt(world, world.spawn.x, world.spawn.z) };
    /** Metres the leader walks in one tick, far from the elf. */
    const stride = (deep: (p: Point) => boolean): number => {
      const flock = arrived(world, elf, 1, 12, deep);
      const p = flock.penguins[0];
      for (let i = 0; i < 600 && p; i++) {
        const { x, z } = p;
        const walking = p.mode === 'walk';
        flock.step(elf, []);
        const step = Math.hypot(p.x - x, p.z - z);
        if (walking && step > 0) return step * 60;
      }
      throw new Error('never walked');
    };
    expect(stride(() => false)).toBeCloseTo(PENGUIN_SPEED, 6);
    expect(stride((p) => p === elf)).toBeCloseTo(PENGUIN_SPEED * DEEP_PACE, 6);
    expect(stride((p) => p !== elf)).toBeCloseTo(PENGUIN_SPEED * DEEP_PACE, 6);
    expect(PENGUIN_SPEED * DEEP_PACE).toBeLessThan(2);
  });

  it('the gift never takes the button from another action in reach', () => {
    const sim = run();
    attacked(sim);
    for (let i = 0; i < 1200 && sim.focus?.id !== GIFT; i++) sim.advance(1);
    expect(sim.focus?.id).toBe(GIFT);
    const { x, z } = sim.player;
    let used = 0;
    const off = sim.interactions.add({
      id: 'mound',
      x: x + 1.2,
      z,
      radius: 1.6,
      verb: 'act.jump',
      enabled: () => true,
      act: () => used++,
    });
    sim.advance(1);
    expect(sim.focus?.id).toBe('mound');
    sim.tick(INTERACT);
    expect(used).toBe(1);
    expect(giving(sim)).toBe(true);
    off();
  });

  it('a slide costs no heart: the elf only lies for half a second', () => {
    let slides = 0;
    for (let seed = 0; seed < 8; seed++) {
      const sim = run(seed, 2);
      breakBlock(sim, 0);
      breakBlock(sim, 1);
      waitForShake(sim);
      const { grid } = sim.world;
      const ice = grid.indices((i) => grid.has(i, TileFlag.Slippery));
      const t = grid.pos(ice[Math.floor(ice.length / 2)] ?? 0);
      const middle = grid.tileCenter(t.x, t.z);
      sim.teleport(middle.x, middle.z);
      const down = () => sim.held;
      for (let i = 0; i < 60 * 20; i++) {
        const { hearts } = sim;
        sim.advance(1);
        if (!down() || sim.shake.phase !== 'idle') continue;
        let held = 0;
        for (; down(); held++) sim.advance(1);
        expect(held, `seed ${seed}`).toBe(SLIDE_STUN);
        expect(sim.hearts, `seed ${seed}`).toBe(hearts);
        slides++;
      }
    }
    expect(slides).toBeGreaterThan(5);
  });

  it('in the lakes the second block brings the shake first, and the shake brings the penguins', () => {
    for (let seed = 0; seed < 10; seed++) {
      const sim = run(seed, 2);
      const order: string[] = [];
      sim.events.on('shake:settled', () => order.push('shake'));
      breakBlock(sim, 0);
      sim.advance(ARRIVE_DELAY * 2);
      expect(giving(sim)).toBe(false);
      breakBlock(sim, 1);
      expect(sim.goals?.cheer).toBe(16);
      for (let i = 0; i < 1200 && !giving(sim); i++) sim.advance(1);
      if (giving(sim)) order.push('penguins');
      expect(order, `seed ${seed}`).toEqual(['shake', 'penguins']);
    }
  });

  it.each([1, 2, 3, 4])(
    'globe %i: they come over firm ground, slower than the elf, and reach him',
    (globe) => {
      for (let seed = 0; seed < 15; seed++) {
        const { world } = new Simulation({ seed, globeIndex: globe, rules: [] });
        const { grid } = world;
        const { x, z } = world.spawn;
        const elf = { x, z, y: heightAt(world, x, z) };
        const flock = arrived(world, elf, seed);
        expect(flock.penguins, `seed ${seed}`).toHaveLength(PENGUINS);
        for (const p of flock.penguins) {
          expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(2);
        }
        let hit = false;
        for (let i = 0; i < ARRIVE_GRACE; i++) expect(flock.step(elf, world.obstacles)).toBeNull();
        for (let i = 0; i < (ARRIVE_MAX / PENGUIN_SPEED + 6) * 60 && !hit; i++) {
          hit = flock.step(elf, world.obstacles) !== null;
          for (const p of flock.penguins) {
            const tile = grid.worldToIndex(p.x, p.z);
            expect(grid.has(tile, TileFlag.Walkable)).toBe(true);
            expect(grid.has(tile, TileFlag.Fragile)).toBe(false);
          }
        }
        expect(hit, `seed ${seed}`).toBe(true);
      }
    },
  );

  it('friends play around the elf: they move about, keep near him and out of him', () => {
    const { world } = new Simulation({ seed: 3, globeIndex: 2, rules: [] });
    const elf = { ...world.spawn, y: 0 };
    const flock = arrived(world, elf);
    for (let i = 0; i < 400; i++) flock.step(elf, world.obstacles);
    flock.give();
    const leader = flock.penguins[0];
    for (let i = 0; i < JOY_TICKS; i++) flock.step(elf, world.obstacles);
    // The first trip is not given up on after a moment.
    let trip = 0;
    for (let i = 0; i < 600; i++) {
      expect(flock.step(elf, world.obstacles)).toBeNull();
      if (leader?.mode === 'walk' && trip === i) trip++;
    }
    expect(trip).toBeGreaterThan(60);
    const walked = flock.penguins.map(() => 0);
    for (let i = 0; i < 60 * 30; i++) {
      flock.step(elf, world.obstacles);
      flock.penguins.forEach((p, k) => {
        walked[k] = (walked[k] ?? 0) + Math.hypot(p.x - p.prevX, p.z - p.prevZ);
        const d = Math.hypot(p.x - elf.x, p.z - elf.z);
        expect(d).toBeGreaterThan(0.5);
        expect(d).toBeLessThan(14);
      });
    }
    for (const w of walked) expect(w).toBeGreaterThan(5);
  });

  it('nobody attacks while the Grinch shakes the globe', () => {
    const { world } = run();
    const elf = { ...world.spawn, y: 0 };
    const flock = arrived(world, elf);
    for (let i = 0; i < 60 * 20 && !flock.winding; i++) flock.step(elf, world.obstacles);
    flock.shake(true);
    for (let i = 0; i < 600; i++) expect(flock.step(elf, world.obstacles)).toBeNull();
    flock.shake(false);
    let hit: Hit | null = null;
    for (let i = 0; i < 600 && !hit; i++) hit = flock.step(elf, world.obstacles);
    expect(hit).not.toBeNull();
  });

  it('the globe can be finished without ever giving a gift, and then they stop', () => {
    const sim = run();
    for (const id of ['lights', 'presents', 'bells']) solveGoal(sim, id);
    expect(sim.goals?.complete).toBe(true);
    sim.advance(1);
    const hurt = hits(sim);
    sim.advance(60 * 30);
    expect(hurt).toEqual([]);
    expect(giving(sim)).toBe(false);
  });

  it('the lakes too, for many seeds, with the penguins around', () => {
    for (let seed = 0; seed < 25; seed++) {
      const sim = run(seed, 2);
      solveAll(sim);
      expect(sim.goals?.complete, `seed ${seed}`).toBe(true);
    }
  }, 60_000);

  it('is deterministic', () => {
    const hash = () => {
      const sim = run(7);
      attacked(sim);
      sim.advance(900);
      return [sim.stateHash(), sim.hearts];
    };
    expect(hash()).toEqual(hash());
  });

  it('leaves nothing behind when switched off', () => {
    const sim = run();
    const clean = new Simulation({ seed: 12345, rules: [] });
    attacked(sim);
    const hurt = hits(sim);
    sim.rules.deactivate(ID);
    expect(sim.tickHookCount()).toBe(0);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.events.listenerCount()).toBe(clean.events.listenerCount() + 1);
    expect(sim.interactions.get(GIFT)).toBeUndefined();
    sim.advance(60 * 20);
    expect(hurt).toEqual([]);
  });
});

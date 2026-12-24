import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { Simulation } from '../../sim/simulation';
import { isMarked } from '../../sim/interact';
import { TileFlag } from '../../world/grid';
import { bridgesReach, heightAt } from '../../world/height';
import { DISRUPTIONS } from '..';
import { claimOf, nearProtected } from '../claimed';
import { DELIVER_REACH, Gift, placeSleigh, SPEED_FLOOR, WEIGHT_EVERY } from './logic';
import rule from '.';

const ID = rule.id;

function run(seed = 12345, globeIndex = 3): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

const speed = (sim: Simulation) => sim.stats.get('player.moveSpeed', 1);
const base = (seed = 12345, globeIndex = 3) =>
  new Simulation({ seed, globeIndex, rules: [] }).stats.get('player.moveSpeed', 1);
const press = (sim: Simulation) => {
  sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
};
const item = (sim: Simulation, id: string) =>
  [...sim.interactions.all()].find((it) => it.id === `${ID}/gift:${id}`);

describe('trukdis-16 gift', () => {
  it('gets 8 % heavier every 4 s in the hands, down to exactly 35 % speed', () => {
    const gift = new Gift();
    for (let i = 0; i < WEIGHT_EVERY - 1; i++) gift.step();
    expect(gift.speed).toBe(1);
    gift.step();
    expect(gift.speed).toBeCloseTo(0.92, 9);
    for (let i = 0; i < 7 * WEIGHT_EVERY; i++) gift.step();
    expect(gift.speed).toBeCloseTo(0.36, 9);
    gift.step();
    for (let i = 0; i < WEIGHT_EVERY; i++) gift.step();
    expect(gift.speed).toBe(SPEED_FLOOR);
    for (let i = 0; i < 60 * 60; i++) gift.step();
    expect(gift.speed).toBe(SPEED_FLOOR);
  });

  it('keeps its weight when put down, and gets no heavier on the ground', () => {
    const gift = new Gift();
    for (let i = 0; i < 2 * WEIGHT_EVERY; i++) gift.step();
    gift.putDown({ x: 1, z: 2 });
    for (let i = 0; i < 10 * WEIGHT_EVERY; i++) gift.step();
    expect(gift.speed).toBeCloseTo(0.84, 9);
    gift.pickUp();
    for (let i = 0; i < WEIGHT_EVERY; i++) gift.step();
    expect(gift.speed).toBeCloseTo(0.76, 9);
  });

  it('waits on open ground far from the start, reachable once the bridge is mended (100 bridge seeds)', () => {
    for (let seed = 0; seed < 100; seed++) {
      const world = new Simulation({ seed, globeIndex: 3, rules: [] }).world;
      const sleigh = placeSleigh(world, createRng(seed));
      if (!sleigh) throw new Error(`no sleigh for seed ${seed}`);
      const { grid, spawn } = world;
      const reach = bridgesReach(world, true, world.obstacles);
      const i = grid.worldToIndex(sleigh.x, sleigh.z);
      expect(reach[i], `seed ${seed}`).toBe(1);
      expect(nearProtected(world).has(i)).toBe(false);
      const farthest = Math.max(
        ...grid
          .indices((k) => !!reach[k])
          .map((k) => {
            const p = grid.pos(k);
            const c = grid.tileCenter(p.x, p.z);
            return Math.hypot(c.x - spawn.x, c.z - spawn.z);
          }),
      );
      expect(Math.hypot(sleigh.x - spawn.x, sleigh.z - spawn.z), `seed ${seed}`).toBeGreaterThan(
        farthest * 0.5,
      );
    }
  });
});

describe('trukdis-16 in the game', () => {
  it('starts in the elf’s hands and slows him every 4 s', () => {
    const sim = run();
    const full = base();
    expect(speed(sim)).toBeCloseTo(full, 9);
    sim.advance(WEIGHT_EVERY);
    expect(speed(sim)).toBeCloseTo(full * 0.92, 9);
  });

  it('hands full: the action puts it down; picked up again it is as heavy as before', () => {
    const sim = run();
    const full = base();
    sim.advance(WEIGHT_EVERY);
    expect(sim.focus?.id).toBe(`${ID}/gift:put`);
    press(sim);
    expect(speed(sim)).toBeCloseTo(full, 9);
    sim.advance(3 * WEIGHT_EVERY);
    expect(sim.focus?.id).toBe(`${ID}/gift:take`);
    press(sim);
    expect(speed(sim)).toBeCloseTo(full * 0.92, 9);
  });

  it('given to the sleigh it lifts the curse for good', () => {
    const sim = run();
    const full = base();
    sim.advance(2 * WEIGHT_EVERY);
    const deliver = item(sim, 'deliver');
    if (!deliver) throw new Error('no sleigh');
    sim.teleport(deliver.x + DELIVER_REACH - 0.3, deliver.z);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.focus?.id).toBe(`${ID}/gift:deliver`);
    press(sim);
    expect(speed(sim)).toBeCloseTo(full, 9);
    sim.advance(60);
    expect(
      [...sim.interactions.all()].filter((it) => it.id.startsWith(`${ID}/`) && it.enabled()),
    ).toHaveLength(0);
  });

  it('his hands are full: no plank while he carries it, and no gift while he carries a plank', () => {
    const sim = run();
    const plank = [...sim.interactions.all()].find((it) => it.id.includes('/plank:'));
    if (!plank) throw new Error('no plank');
    sim.advance(1);
    expect(plank.enabled()).toBe(false);
    // The tutorial goal still shows where its planks lie.
    expect(isMarked(plank)).toBe(true);
    press(sim);
    const lies = item(sim, 'take');
    expect(lies?.enabled()).toBe(true);
    expect(plank.enabled()).toBe(true);
    sim.teleport(plank.x, plank.z);
    sim.tick({ moveX: 0, moveZ: 0 });
    press(sim);
    expect(sim.goals?.carrying()).toBe(true);
    expect(lies?.enabled()).toBe(false);
    const others = [...sim.interactions.all()].filter((it) => it.id.includes('/plank:'));
    expect(others.some(isMarked)).toBe(false);
  });

  it('at its heaviest he still crosses the ice without a crack, corner to corner too', () => {
    const sim = run();
    const { grid } = sim.world;
    for (const i of grid.indices((k) => grid.has(k, TileFlag.Fragile))) {
      grid.setFlag(i, TileFlag.Fragile, false);
    }
    const kept = nearProtected(sim.world);
    const patch = grid
      .indices((i) => grid.has(i, TileFlag.Walkable) && !kept.has(i))
      .map((i) => grid.tileCenter(grid.pos(i).x, grid.pos(i).z))
      .find((c) =>
        [-1, 0, 1].every((dx) =>
          [-1, 0, 1].every((dz) => {
            const j = grid.worldToIndex(c.x + dx, c.z + dz);
            return (
              j >= 0 &&
              grid.has(j, TileFlag.Walkable) &&
              heightAt(sim.world, c.x + dx, c.z + dz) === heightAt(sim.world, c.x, c.z) &&
              sim.world.obstacles.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > o.r + 2)
            );
          }),
        ),
      );
    if (!patch) throw new Error('no open patch');
    sim.advance(10 * WEIGHT_EVERY);
    expect(speed(sim)).toBeCloseTo(base() * SPEED_FLOOR, 9);
    grid.setFlag(grid.worldToIndex(patch.x, patch.z), TileFlag.Fragile, true);
    let cracks = 0;
    sim.events.on('fragile:crack', () => cracks++);
    for (const [dx, dz] of [
      [1, 0],
      [Math.SQRT1_2, Math.SQRT1_2],
    ] as const) {
      sim.teleport(patch.x - dx, patch.z - dz);
      sim.advance(100, { moveX: dx, moveZ: dz });
      expect((sim.player.x - patch.x) * dx + (sim.player.z - patch.z) * dz).toBeGreaterThan(0.71);
    }
    expect(cracks).toBe(0);
    // Standing on it still breaks it, only later.
    sim.teleport(patch.x, patch.z);
    sim.advance(Math.ceil((0.8 * 60) / SPEED_FLOOR) + 1);
    expect(cracks).toBe(1);
  });

  it('with all curses of the bridges on, the sleigh never stands on another one’s thing', () => {
    const mine = DISRUPTIONS.filter((d) => d.activation?.globes.includes(3));
    for (let seed = 0; seed < 25; seed++) {
      const sim = new Simulation({
        seed,
        globeIndex: 3,
        rules: mine,
        activeRules: mine.map((d) => d.id),
      });
      const sleigh = item(sim, 'deliver');
      if (!sleigh) continue;
      const i = sim.world.grid.worldToIndex(sleigh.x, sleigh.z);
      expect(claimOf(sim.world, sim.zones, i, true), `seed ${seed}`).not.toBe(2);
    }
  });

  it('is never put down on a plank or ice that may fall away', () => {
    const sim = run();
    const { grid } = sim.world;
    const fragile = grid.indices((i) => grid.has(i, TileFlag.Fragile))[0];
    if (fragile === undefined) throw new Error('no fragile tile');
    const p = grid.pos(fragile);
    const c = grid.tileCenter(p.x, p.z);
    sim.teleport(c.x, c.z);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.focus?.id).not.toBe(`${ID}/gift:put`);
  });

  it('leaves nothing behind when switched off', () => {
    const sim = run();
    const obstacles = sim.world.obstacles.length;
    const hooks = sim.tickHookCount();
    sim.advance(WEIGHT_EVERY);
    sim.rules.deactivate(ID);
    expect(sim.world.obstacles).toHaveLength(obstacles - 1);
    expect(sim.tickHookCount()).toBe(hooks - 1);
    expect(sim.stats.modifierCount()).toBe(0);
    expect([...sim.interactions.all()].some((it) => it.id.startsWith(`${ID}/`))).toBe(false);
  });
});

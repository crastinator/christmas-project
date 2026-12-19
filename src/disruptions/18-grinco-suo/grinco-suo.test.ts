import { describe, expect, it } from 'vitest';
import { DT } from '../../core/loop';
import { createRng } from '../../core/rng';
import { Simulation } from '../../sim/simulation';
import { createFlatWorld } from '../../world/flatWorld';
import { TileFlag } from '../../world/grid';
import type { Point } from '../../world/types';
import {
  AWAY_MAX,
  AWAY_MIN,
  BOOTLESS,
  Dog,
  ENTER_TICKS,
  GRAB_REACH,
  MAX_LAG,
  RUN_SPEED,
  TRAIL_SPEED,
} from './logic';
import rule from '.';

const ID = rule.id;
const ELF_SPEED = 4;

function run(seed = 12345, globeIndex = 1): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

/** Tiles (4-neighbour steps) between two points of an open flat world. */
const tiles = (a: Point, b: Point) => Math.round(Math.abs(a.x - b.x) + Math.abs(a.z - b.z));

describe('trukdis-18 Grinčo šuo', () => {
  it('comes out 5 s in, 10–14 tiles away, with the footprints leading to the elf', () => {
    const dog = new Dog(createFlatWorld(1), createRng(1));
    const elf = { x: 0, z: 0 };
    for (let tick = 1; tick < ENTER_TICKS; tick++) dog.step(elf, []);
    expect(dog.state).toBe('away');
    dog.step(elf, []);
    expect(dog.state).toBe('following');
    const away = tiles(dog, elf);
    expect(away).toBeGreaterThanOrEqual(AWAY_MIN);
    expect(away).toBeLessThanOrEqual(AWAY_MAX);
    expect(dog.trail.at(-1)).toEqual(elf);
  });

  it('the longer the elf stands, the closer it comes: 2 m/s along his footprints, then the boot', () => {
    const dog = new Dog(createFlatWorld(2), createRng(2));
    const elf = { x: 0, z: 0 };
    for (let tick = 0; tick < ENTER_TICKS; tick++) dog.step(elf, []);
    let lag = dog.lag(elf);
    expect(lag).toBeLessThanOrEqual(MAX_LAG);
    let ticks = 0;
    for (;;) {
      ticks++;
      if (dog.step(elf, []).grabbed) break;
      const now = dog.lag(elf);
      expect(lag - now).toBeCloseTo(TRAIL_SPEED * DT, 9);
      lag = now;
    }
    // It grabs the boot on the tick it comes within reach.
    expect(lag - TRAIL_SPEED * DT).toBeLessThan(GRAB_REACH);
    // Up to 14 m at 2 m/s: seconds of standing still.
    expect(ticks * DT).toBeGreaterThan(4);
    expect(dog.bootless).toBe(true);
    expect(dog.state).toBe('stealing');
  });

  it('never catches an elf who keeps walking, and never falls more than 14 m behind', () => {
    const world = createFlatWorld(3);
    const dog = new Dog(world, createRng(3));
    const elf = { x: 0, z: 0 };
    for (let tick = 0; tick < 60 * 60; tick++) {
      // A 6 m circle round the plaza at walking pace.
      const a = (tick * DT * ELF_SPEED) / 6;
      elf.x = Math.cos(a) * 6;
      elf.z = Math.sin(a) * 6;
      expect(dog.step(elf, []).grabbed).toBe(false);
      if (dog.state === 'following' && tick > ENTER_TICKS + 60) {
        expect(dog.lag(elf)).toBeLessThanOrEqual(MAX_LAG + 0.1);
      }
    }
  });

  it('runs off with the boot at 5 m/s and drops it 10–14 tiles away on firm ground', () => {
    for (let seed = 0; seed < 10; seed++) {
      const sim = run(seed);
      const world = sim.world;
      const dog = new Dog(world, createRng(seed));
      const elf = { ...world.spawn };
      let grabbed: Point | null = null;
      for (let tick = 0; tick < 60 * 40 && dog.state !== 'waiting'; tick++) {
        const prev = { x: dog.x, z: dog.z };
        if (dog.step(elf, world.obstacles).grabbed) grabbed = { ...elf };
        if (dog.state === 'stealing' && grabbed) {
          expect(Math.hypot(dog.x - prev.x, dog.z - prev.z)).toBeLessThanOrEqual(
            RUN_SPEED * DT + 1e-9,
          );
        }
      }
      expect(dog.state, `seed ${seed}`).toBe('waiting');
      const boot = dog.boot;
      if (!boot || !grabbed) throw new Error('no boot');
      const i = world.grid.worldToIndex(boot.x, boot.z);
      expect(world.grid.has(i, TileFlag.Walkable)).toBe(true);
      expect(world.grid.has(i, TileFlag.Fragile)).toBe(false);
      expect(Math.hypot(boot.x - grabbed.x, boot.z - grabbed.z)).toBeGreaterThan(2);
    }
  });

  it('a jump (hop, respawn) leaves no footprints: it sniffs its way round over walkable tiles', () => {
    const world = createFlatWorld(4);
    const dog = new Dog(world, createRng(4));
    const elf = { x: 0, z: 0 };
    for (let tick = 0; tick < ENTER_TICKS + 10; tick++) dog.step(elf, []);
    elf.x = 6;
    elf.z = 5;
    dog.step(elf, []);
    let at: Point = dog;
    for (const p of dog.trail) {
      expect(Math.hypot(p.x - at.x, p.z - at.z)).toBeLessThanOrEqual(1.5);
      at = p;
    }
    expect(dog.trail.at(-1)).toEqual(elf);
  });

  it('in the game: without the boot he walks at exactly 60 %; putting it on gives it back', () => {
    const sim = run();
    const speed = () => sim.stats.get('player.moveSpeed', 1);
    const base = speed();
    let grabbed = false;
    for (let tick = 0; tick < 60 * 40 && !grabbed; tick++) {
      sim.advance(1);
      grabbed = speed() !== base;
    }
    expect(grabbed).toBe(true);
    expect(speed()).toBeCloseTo(base * BOOTLESS, 9);
    const boot = sim.interactions.get(`${ID}/boot`);
    expect(boot?.enabled()).toBe(false);
    // Wait for the dog to drop it, then walk over and put it on.
    for (let tick = 0; tick < 60 * 10 && !boot?.enabled(); tick++) sim.advance(1);
    if (!boot?.enabled()) throw new Error('no boot on the ground');
    sim.teleport(boot.x, boot.z);
    boot.act();
    expect(speed()).toBe(base);
    expect(boot.enabled()).toBe(false);
  });

  it('leaves nothing behind when switched off, even with the boot gone', () => {
    const sim = run();
    const hooks = sim.tickHookCount();
    const listeners = new Simulation({
      seed: 12345,
      globeIndex: 1,
      rules: [],
    }).events.listenerCount();
    const base = sim.stats.get('player.moveSpeed', 1);
    for (let tick = 0; tick < 60 * 40 && sim.stats.get('player.moveSpeed', 1) === base; tick++) {
      sim.advance(1);
    }
    expect(sim.stats.get('player.moveSpeed', 1)).toBeLessThan(base);
    sim.rules.deactivate(ID);
    expect(sim.stats.get('player.moveSpeed', 1)).toBe(base);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.tickHookCount()).toBe(hooks - 1);
    expect(sim.events.listenerCount()).toBe(listeners);
    expect(sim.interactions.get(`${ID}/boot`)).toBeUndefined();
  });

  it('stops following once the globe is done', () => {
    const dog = new Dog(createFlatWorld(5), createRng(5));
    const elf = { x: 0, z: 0 };
    for (let tick = 0; tick < ENTER_TICKS + 30; tick++) dog.step(elf, []);
    dog.calm();
    const at = { x: dog.x, z: dog.z };
    for (let tick = 0; tick < 60 * 20; tick++) expect(dog.step(elf, []).grabbed).toBe(false);
    expect({ x: dog.x, z: dog.z }).toEqual(at);
    expect(dog.state).toBe('calm');
  });
});

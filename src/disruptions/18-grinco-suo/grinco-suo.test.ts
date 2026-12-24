import { describe, expect, it } from 'vitest';
import { DT } from '../../core/loop';
import { createRng } from '../../core/rng';
import { passableMask } from '../../nav/reach';
import { PLAYER_RADIUS, Simulation } from '../../sim/simulation';
import { createFlatWorld } from '../../world/flatWorld';
import { TileFlag } from '../../world/grid';
import type { Point } from '../../world/types';
import { BOOT_GAP, Dog, OUT_OF_SIGHT, STILL_TICKS } from './logic';
import rule from '.';

const ID = rule.id;
const ELF_SPEED = 4;

function run(seed = 12345, globeIndex = 1): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

/** Tiles (4-neighbour steps) between two points of an open flat world. */
const tiles = (a: Point, b: Point) => Math.round(Math.abs(a.x - b.x) + Math.abs(a.z - b.z));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** A dog that has just come out, 20 s into an open flat globe, the elf standing at the centre. */
function arrived(seed: number): { dog: Dog; elf: { x: number; z: number } } {
  const dog = new Dog(createFlatWorld(seed), createRng(seed));
  const elf = { x: 0, z: 0 };
  for (let tick = 0; tick < 20 * 60; tick++) dog.step(elf, []);
  return { dog, elf };
}

describe('trukdis-18 Grinčo šuo', () => {
  it('comes out exactly 20 s in, 10–14 tiles away, the footprints leading to the elf', () => {
    const dog = new Dog(createFlatWorld(1), createRng(1));
    const elf = { x: 0, z: 0 };
    for (let tick = 1; tick < 20 * 60; tick++) dog.step(elf, []);
    expect(dog.state).toBe('away');
    dog.step(elf, []);
    expect(dog.state).toBe('following');
    expect(tiles(dog, elf)).toBeGreaterThanOrEqual(10);
    expect(tiles(dog, elf)).toBeLessThanOrEqual(14);
    expect(dog.trail.at(-1)).toEqual(elf);
  });

  it('comes out of the forest, never into the open right by the elf (60 forest seeds)', () => {
    let far = 0;
    for (let seed = 0; seed < 60; seed++) {
      const { world } = run(seed);
      const dog = new Dog(world, createRng(seed));
      for (let tick = 0; tick < 20 * 60; tick++) dog.step(world.spawn, world.obstacles);
      expect(dog.state, `seed ${seed}`).toBe('following');
      const d = distance(dog, world.spawn);
      expect(d, `seed ${seed}`).toBeGreaterThan(8);
      if (d >= OUT_OF_SIGHT) far++;
    }
    expect(far).toBeGreaterThan(50);
  });

  it('does not count the time the elf cannot walk: a stun or a scene is not standing still', () => {
    const { dog, elf } = arrived(3);
    for (let tick = 0; tick < 60 * 30 && !dog.warning; tick++) dog.step(elf, []);
    expect(dog.warning).toBe(true);
    for (let tick = 0; tick < 10 * 60; tick++) {
      expect(dog.step({ ...elf, held: true }, []).grabbed).toBe(false);
    }
    dog.resume();
    expect(dog.warning).toBe(false);
    for (let tick = 1; tick < 3 * 60; tick++) expect(dog.step(elf, []).grabbed).toBe(false);
    expect(dog.step(elf, []).grabbed).toBe(true);
  });

  it('in the game: standing in the scene of another rule costs no boot', () => {
    const sim = run();
    const speed = () => sim.stats.get('player.moveSpeed', 1);
    const base = speed();
    for (let tick = 0; tick < 60 * 40 && speed() === base; tick++) sim.advance(1);
    const grabbed = sim.clock.tick;
    const again = run();
    again.advance(grabbed - 30);
    expect(again.takeStage('trukdis-15', 'watch')).toBe(true);
    again.advance(5 * 60);
    again.leaveStage('trukdis-15');
    again.advance(STILL_TICKS - 5);
    expect(again.stats.get('player.moveSpeed', 1)).toBe(base);
    again.advance(10);
    expect(again.stats.get('player.moveSpeed', 1)).toBeLessThan(base);
  });

  it('runs off round the elf, never through him', () => {
    for (let seed = 0; seed < 40; seed++) {
      const { dog, elf } = arrived(seed);
      for (let tick = 0; tick < 60 * 30 && !dog.bootless; tick++) dog.step(elf, []);
      expect(dog.bootless).toBe(true);
      const start = distance(dog, elf);
      for (let tick = 0; tick < 60 * 10 && dog.state === 'stealing'; tick++) {
        dog.step(elf, []);
        expect(distance(dog, elf), `seed ${seed}`).toBeGreaterThanOrEqual(
          Math.min(start, PLAYER_RADIUS),
        );
      }
      expect(dog.state).toBe('waiting');
    }
  });

  it('without a way to the elf it waits where it is, and goes on when there is one', () => {
    const { dog, elf } = arrived(9);
    for (let tick = 0; tick < 60 * 20 && dog.lag(elf) > 3; tick++) dog.step(elf, []);
    // The elf is put behind a closed ring of rocks nearby.
    const ring = Array.from({ length: 24 }, (_, k) => ({
      x: 4 + Math.cos((k * Math.PI) / 12) * 2.5,
      z: Math.sin((k * Math.PI) / 12) * 2.5,
      r: 0.5,
    }));
    const away = { x: 4, z: 0 };
    const at = { x: dog.x, z: dog.z };
    expect(distance(at, away)).toBeLessThan(OUT_OF_SIGHT);
    for (let tick = 0; tick < 5 * 60; tick++) {
      expect(dog.step(away, ring).grabbed).toBe(false);
      expect({ x: dog.x, z: dog.z }).toEqual(at);
    }
    for (let tick = 0; tick < 5 * 60; tick++) {
      const before = { x: dog.x, z: dog.z };
      dog.step(away, []);
      expect(distance(before, dog)).toBeLessThan(0.1);
    }
    expect(distance(dog, away)).toBeLessThan(distance(at, away));
  });

  it('the longer the elf stands, the closer it sniffs: at most 1.5 m/s, speeding up smoothly', () => {
    const { dog, elf } = arrived(2);
    let lag = dog.lag(elf);
    let pace = dog.pace;
    for (let tick = 0; tick < 60 * 15 && !dog.warning; tick++) {
      dog.step(elf, []);
      const now = dog.lag(elf);
      expect(lag - now).toBeLessThanOrEqual(1.5 * DT + 1e-9);
      expect(lag - now).toBeLessThanOrEqual(dog.pace * DT + 1e-9);
      // 9 m/s²: never a jump in speed.
      expect(Math.abs(dog.pace - pace)).toBeLessThanOrEqual(9 * DT + 1e-9);
      pace = dog.pace;
      lag = now;
    }
    expect(lag).toBeLessThan(0.8);
  });

  it('crouches (the warning) at least 1 s before the grab, and only after 3 s of standing', () => {
    const { dog, elf } = arrived(3);
    let stood = 20 * 60;
    let warned = -1;
    let grabbedAt = -1;
    for (let tick = 0; tick < 60 * 30 && grabbedAt < 0; tick++) {
      stood++;
      if (dog.step(elf, []).grabbed) grabbedAt = tick;
      else if (dog.warning && warned < 0) warned = tick;
    }
    expect(grabbedAt - warned).toBeGreaterThanOrEqual(60);
    expect(stood).toBeGreaterThanOrEqual(3 * 60);
    expect(dog.bootless).toBe(true);
    expect(dog.state).toBe('stealing');
  });

  it('a single step cancels the grab, even right within reach', () => {
    const { dog, elf } = arrived(4);
    for (let tick = 0; tick < 60 * 30 && !dog.warning; tick++) dog.step(elf, []);
    expect(dog.warning).toBe(true);
    elf.x += 0.01;
    expect(dog.step(elf, []).grabbed).toBe(false);
    expect(dog.warning).toBe(false);
    // The 3 s start over from the step.
    for (let tick = 1; tick < 3 * 60; tick++) expect(dog.step(elf, []).grabbed).toBe(false);
    expect(dog.step(elf, []).grabbed).toBe(true);
  });

  it('never steals from an elf who keeps walking, and never falls more than 14 m behind', () => {
    const dog = new Dog(createFlatWorld(5), createRng(5));
    const elf = { x: 0, z: 0 };
    for (let tick = 0; tick < 60 * 90; tick++) {
      // A 6 m circle round the plaza at walking pace.
      const a = (tick * DT * ELF_SPEED) / 6;
      elf.x = Math.cos(a) * 6;
      elf.z = Math.sin(a) * 6;
      expect(dog.step(elf, []).grabbed).toBe(false);
      expect(dog.bootless).toBe(false);
      if (dog.state === 'following' && tick > 20 * 60 + 60) {
        expect(dog.lag(elf)).toBeLessThanOrEqual(14 + 0.1);
      }
    }
  });

  it('runs off at most 5 m/s, 5–7 tiles, and drops the boot on firm ground it sits behind', () => {
    for (let seed = 0; seed < 10; seed++) {
      const world = run(seed).world;
      const dog = new Dog(world, createRng(seed));
      const elf = { ...world.spawn };
      let ran = 0;
      let pace = 0;
      for (let tick = 0; tick < 60 * 60 && dog.state !== 'waiting'; tick++) {
        const before = { x: dog.x, z: dog.z };
        dog.step(elf, world.obstacles);
        if (dog.state !== 'stealing') continue;
        const now = distance(before, dog);
        expect(now).toBeLessThanOrEqual(5 * DT + 1e-9);
        expect(now).toBeLessThanOrEqual(dog.pace * DT + 1e-9);
        expect(Math.abs(dog.pace - pace)).toBeLessThanOrEqual(9 * DT + 1e-9);
        pace = dog.pace;
        // Along its path (corners make the chord shorter): what it meant to walk.
        ran += Math.min(dog.pace * DT, now + 0.03);
      }
      expect(dog.state, `seed ${seed}`).toBe('waiting');
      const boot = dog.boot;
      if (!boot) throw new Error('no boot');
      const i = world.grid.worldToIndex(boot.x, boot.z);
      expect(world.grid.has(i, TileFlag.Walkable)).toBe(true);
      expect(world.grid.has(i, TileFlag.Fragile)).toBe(false);
      // Tile centres 5–7 steps away; the elf stood up to half a tile off his centre.
      expect(ran + BOOT_GAP).toBeGreaterThanOrEqual(5 - 0.75);
      expect(ran + BOOT_GAP).toBeLessThanOrEqual(7 + 0.75);
      expect(distance(dog, boot)).toBeLessThanOrEqual(BOOT_GAP + 1e-9);
    }
  });

  it('coming back to the running dog or to the dropped boot puts it back on', () => {
    const chase = arrived(6);
    for (let tick = 0; tick < 60 * 30 && !chase.dog.bootless; tick++) {
      chase.dog.step(chase.elf, []);
    }
    // Standing where it grabbed the boot does not take it back: only a new approach does.
    chase.dog.step(chase.elf, []);
    expect(chase.dog.bootless).toBe(true);
    for (let tick = 0; tick < 3 * 60 && distance(chase.dog, chase.elf) < 1.2; tick++) {
      chase.dog.step(chase.elf, []);
    }
    chase.elf.x = chase.dog.x;
    chase.elf.z = chase.dog.z;
    chase.dog.step(chase.elf, []);
    expect(chase.dog.bootless).toBe(false);
    expect(chase.dog.state).toBe('resting');

    const fetch = arrived(7);
    for (let tick = 0; tick < 60 * 40 && !fetch.dog.boot; tick++) fetch.dog.step(fetch.elf, []);
    const boot = fetch.dog.boot;
    if (!boot) throw new Error('no boot');
    fetch.dog.step({ x: boot.x + 0.9, z: boot.z }, []);
    expect(fetch.dog.bootless).toBe(false);
  });

  it('after the boot is back it leaves the elf be for exactly 90 s, then sniffs 5 s first', () => {
    const { dog, elf } = arrived(8);
    for (let tick = 0; tick < 60 * 40 && !dog.boot; tick++) dog.step(elf, []);
    const boot = dog.boot;
    if (!boot) throw new Error('no boot');
    elf.x = boot.x;
    elf.z = boot.z;
    dog.step(elf, []);
    expect(dog.state).toBe('resting');
    for (let tick = 1; tick < 90 * 60; tick++) {
      expect(dog.step(elf, []).grabbed).toBe(false);
      expect(dog.warning).toBe(false);
    }
    expect(dog.state).toBe('resting');
    dog.step(elf, []);
    expect(dog.state).toBe('following');
    // Armed again on the 300th step; then it still crouches 1 s before a grab.
    for (let tick = 1; tick < 5 * 60; tick++) {
      dog.step(elf, []);
      expect(dog.warning).toBe(false);
    }
    for (let tick = 0; tick < 60; tick++) expect(dog.step(elf, []).grabbed).toBe(false);
  });

  it('a walking elf leaves a footprint every 0.25 m; without the boot the left ones are of a sock', () => {
    const { dog, elf } = arrived(10);
    const walk = (metres: number) => {
      for (let i = 0; i < Math.round(metres / (ELF_SPEED * DT)); i++) {
        elf.x += ELF_SPEED * DT;
        dog.step(elf, []);
      }
    };
    expect(dog.tracks).toEqual([]);
    walk(2);
    // Four steps of 1/15 m reach 0.25 m: 30 steps, 7 prints, left and right in turn.
    expect(dog.tracks).toHaveLength(7);
    dog.tracks.forEach((print, i) => {
      const before = dog.tracks[i - 1];
      if (before) expect(print.side).toBe(-before.side);
      expect(print.sock).toBe(false);
    });

    for (let tick = 0; tick < 60 * 40 && !dog.boot; tick++) dog.step(elf, []);
    expect(dog.bootless).toBe(true);
    // The dog has sniffed up the old prints; new ones start from there.
    const old = dog.tracks.length;
    for (let i = 0; i < 12; i++) {
      elf.z -= ELF_SPEED * DT;
      dog.step(elf, []);
    }
    const fresh = dog.tracks.slice(old);
    expect(fresh.length).toBeGreaterThanOrEqual(2);
    for (const print of fresh) expect(print.sock).toBe(print.side === -1);
    expect(fresh.some((print) => print.sock)).toBe(true);
  });

  it('a jump (hop, respawn) leaves no footprints: it sniffs its way round over walkable tiles', () => {
    const { dog, elf } = arrived(9);
    for (let tick = 0; tick < 10; tick++) dog.step(elf, []);
    elf.x = 6;
    elf.z = 5;
    dog.step(elf, []);
    let at: Point = { x: dog.x, z: dog.z };
    for (const p of dog.trail) {
      expect(distance(p, at)).toBeLessThanOrEqual(1.5);
      at = p;
    }
    expect(dog.trail.at(-1)).toEqual(elf);
  });

  it('after a respawn from beside a tree or a house it goes round them, never through', () => {
    let tried = 0;
    for (let seed = 0; seed < 8; seed++) {
      const { world } = run(seed);
      const { grid, obstacles, spawn } = world;
      const passable = passableMask(grid, obstacles);
      const inside = (p: Point, margin: number) =>
        obstacles.some((o) => distance(p, o) < o.r + margin);
      // Where the elf can stand although the tile's centre is too close to an obstacle.
      const beside = grid
        .indices((i) => grid.has(i, TileFlag.Walkable) && !passable[i])
        .flatMap((i) => {
          const c = grid.tileCenter(grid.pos(i).x, grid.pos(i).z);
          return [-0.45, 0.45].flatMap((x) =>
            [-0.45, 0.45].map((z) => ({ x: c.x + x, z: c.z + z })),
          );
        })
        .filter((p) => !inside(p, PLAYER_RADIUS) && distance(p, spawn) > 3);
      for (let n = 0; n < beside.length; n += Math.ceil(beside.length / 12)) {
        const from = beside[n];
        if (!from) continue;
        const dog = new Dog(world, createRng(seed));
        for (let tick = 0; tick < 20 * 60 + 5 * 60; tick++) dog.step(from, obstacles);
        if (dog.state !== 'following') continue;
        tried++;
        for (let tick = 0; tick < 60 * 15; tick++) {
          dog.step(spawn, obstacles);
          expect(inside(dog, 0), `seed ${seed} from ${from.x},${from.z}`).toBe(false);
        }
      }
    }
    expect(tried).toBeGreaterThan(20);
  });

  it('in the game: without the boot he walks at exactly 80 %; walking to it gives it back', () => {
    const sim = run();
    const speed = () => sim.stats.get('player.moveSpeed', 1);
    const base = speed();
    for (let tick = 0; tick < 60 * 40 && speed() === base; tick++) sim.advance(1);
    expect(speed()).toBeCloseTo(base * 0.8, 9);
    // Let it drop the boot, then walk over the tiles nearby until he finds it.
    sim.advance(3 * 60);
    const { grid } = sim.world;
    const spawn = sim.world.spawn;
    const near = grid
      .indices((i) => grid.has(i, TileFlag.Walkable))
      .map((i) => grid.tileCenter(grid.pos(i).x, grid.pos(i).z))
      .filter((c) => distance(c, spawn) <= 9);
    for (const c of near) {
      if (speed() === base) break;
      sim.teleport(c.x, c.z);
      sim.advance(1);
    }
    expect(speed()).toBe(base);
    // 90 s of standing still: the boot stays on.
    sim.advance(90 * 60 - 60);
    expect(speed()).toBe(base);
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
  });

  it('stops following once the globe is done, and gives the boot back', () => {
    const { dog, elf } = arrived(10);
    for (let tick = 0; tick < 60 * 30 && !dog.bootless; tick++) dog.step(elf, []);
    expect(dog.bootless).toBe(true);
    dog.calm();
    expect(dog.bootless).toBe(false);
    const at = { x: dog.x, z: dog.z };
    for (let tick = 0; tick < 60 * 20; tick++) expect(dog.step(elf, []).grabbed).toBe(false);
    expect({ x: dog.x, z: dog.z }).toEqual(at);
    expect(dog.state).toBe('calm');
  });
});

import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { Simulation } from '../../sim/simulation';
import { passableMask, reachable } from '../../nav/reach';
import { bridgesReach, heightAt, heightStep } from '../../world/height';
import type { Obstacle, Point, WorldData } from '../../world/types';
import { TileFlag } from '../../world/grid';
import { nearProtected } from '../claimed';
import {
  FALL_TICKS,
  FIRST_LAUGH,
  HIT_RADIUS,
  KNOCKBACK,
  Laughter,
  LETTER_LIFE,
  LETTER_RADIUS,
  LETTER_SPACING,
  STUN_TICKS,
  WORD_GAP,
  WORDS,
} from './logic';
import rule from '.';

const ID = rule.id;

function run(seed = 12345, globeIndex = 4): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

/** An open spot where a whole word can stand, away from the start. */
function openSpot(world: WorldData): Point {
  const kept = nearProtected(world);
  const { grid, spawn } = world;
  const free = (x: number, z: number) => {
    if (!grid.inGlobe(x, z)) return false;
    const i = grid.idx(x, z);
    return grid.has(i, TileFlag.Walkable) && !kept.has(i) && !world.heights?.rails[i];
  };
  // A whole 3×3 patch of free ground, so a word lands there whichever way the camera looks.
  const spot = grid
    .indices(() => true)
    .map((i) => grid.pos(i))
    .filter((p) => [-1, 0, 1].every((dz) => [-1, 0, 1].every((dx) => free(p.x + dx, p.z + dz))))
    .map((p) => grid.tileCenter(p.x, p.z))
    .find(
      (c) =>
        Math.hypot(c.x - spawn.x, c.z - spawn.z) > 4 &&
        world.obstacles.every((o) => Math.hypot(c.x - o.x, c.z - o.z) > o.r + 1.5),
    );
  if (!spot) throw new Error('no open spot');
  return spot;
}

function setUp(seed = 1) {
  const world = run(seed).world;
  return { world, laughter: new Laughter(world, createRng(seed)), spot: openSpot(world) };
}

describe('trukdis-14 logic', () => {
  it('the first laugh comes at exactly 6 s and drops 3 words „CHA“, 0.6 s apart, over the elf', () => {
    const { world, laughter, spot } = setUp();
    const elf: Point = { ...spot };
    for (let tick = 1; tick < FIRST_LAUGH; tick++) laughter.step(elf, world.obstacles, tick);
    expect(laughter.letters).toHaveLength(0);
    laughter.step(elf, world.obstacles, FIRST_LAUGH);
    expect(laughter.laughedAt).toBe(FIRST_LAUGH);
    expect(laughter.letters.map((l) => l.glyph)).toEqual(['C', 'H', 'A']);
    const [c, h, a] = laughter.letters;
    if (!c || !h || !a) throw new Error('no word');
    expect(h.x).toBe(elf.x);
    expect(h.z).toBe(elf.z);
    expect(Math.hypot(c.x - h.x, c.z - h.z)).toBeCloseTo(LETTER_SPACING, 9);
    expect(Math.hypot(a.x - h.x, a.z - h.z)).toBeCloseTo(LETTER_SPACING, 9);
    for (let k = 1; k < WORD_GAP; k++) laughter.step(elf, world.obstacles, FIRST_LAUGH + k);
    expect(laughter.letters.length).toBe(3);
    laughter.step(elf, world.obstacles, FIRST_LAUGH + WORD_GAP);
    expect(laughter.letters.length).toBe(6);
    for (let k = 1; k <= WORD_GAP; k++) {
      laughter.step(elf, world.obstacles, FIRST_LAUGH + WORD_GAP + k);
    }
    expect(laughter.letters.filter((l) => l.fall > 0 || l.standing).length).toBeLessThanOrEqual(
      WORDS * 3,
    );
  });

  it('a letter falls for exactly 1.2 s; on an elf who stays it hits and throws him out', () => {
    const { world, laughter, spot } = setUp();
    const elf: Point = { ...spot };
    for (let tick = 1; tick < FIRST_LAUGH + FALL_TICKS; tick++) {
      expect(laughter.step(elf, world.obstacles, tick).hit).toBeNull();
    }
    const hit = laughter.step(elf, world.obstacles, FIRST_LAUGH + FALL_TICKS).hit;
    expect(hit).not.toBeNull();
    expect(Math.hypot(hit?.vx ?? 0, hit?.vz ?? 0)).toBeCloseTo(KNOCKBACK, 9);
  });

  it('hits once a laugh: the later words only fall beside him', () => {
    const { world, laughter, spot } = setUp();
    let hits = 0;
    const end = FIRST_LAUGH + (WORDS - 1) * WORD_GAP + FALL_TICKS;
    for (let tick = 1; tick <= end; tick++) {
      if (laughter.step({ ...spot }, world.obstacles, tick).hit) hits++;
    }
    expect(hits).toBe(1);
  });

  it('never hits an elf in the air or on another storey', () => {
    for (const elsewhere of [{ airborne: true }, { y: 100 }]) {
      const { world, laughter, spot } = setUp();
      for (let tick = 1; tick <= FIRST_LAUGH + 4 * FALL_TICKS; tick++) {
        expect(laughter.step({ ...spot, ...elsewhere }, world.obstacles, tick).hit).toBeNull();
      }
    }
  });

  it('an elf who walks away from the shadows is never hit', () => {
    const { world, laughter, spot } = setUp();
    const elf: Point = { ...spot };
    let tick = 0;
    for (; tick < FIRST_LAUGH;) laughter.step(elf, world.obstacles, ++tick);
    // After each word he walks 4 m/s straight on: out from under it before it lands.
    for (let k = 0; k < 300; k++) {
      elf.x += 4 / 60;
      if (Math.hypot(elf.x, elf.z) > world.grid.radius - 2) elf.x = -elf.x;
      expect(laughter.step(elf, world.obstacles, ++tick).hit).toBeNull();
    }
    expect(HIT_RADIUS).toBeLessThan(LETTER_SPACING);
  });

  it('landed letters stand exactly 10 s, then are gone', () => {
    const { world, laughter, spot } = setUp();
    const elf: Point = { ...spot };
    let tick = 0;
    let landedAt = -1;
    let id = -1;
    while (landedAt < 0 && tick < FIRST_LAUGH + 300) {
      const step = laughter.step(elf, world.obstacles, ++tick);
      const l = step.landed[0];
      if (l) {
        landedAt = tick;
        id = l.id;
      }
    }
    expect(landedAt).toBeGreaterThan(0);
    let goneAt = -1;
    while (goneAt < 0 && tick < landedAt + LETTER_LIFE + 5) {
      if (laughter.step(elf, world.obstacles, ++tick).gone.some((l) => l.id === id)) goneAt = tick;
    }
    expect(goneAt - landedAt).toBe(LETTER_LIFE);
  });

  it('after the win no more laughs, and letters in the air vanish', () => {
    const { world, laughter, spot } = setUp();
    const elf: Point = { ...spot };
    let tick = 0;
    while (tick < FIRST_LAUGH) laughter.step(elf, world.obstacles, ++tick);
    expect(laughter.letters.length).toBeGreaterThan(0);
    laughter.calm();
    expect(laughter.letters.filter((l) => l.fall > 0)).toHaveLength(0);
    for (let k = 0; k < 60 * 60; k++) laughter.step(elf, world.obstacles, ++tick);
    expect(laughter.letters).toHaveLength(0);
    expect(laughter.laughedAt).toBe(FIRST_LAUGH);
  });
});

describe('trukdis-14 in the game', () => {
  it('a letter landing on a still elf stuns him for exactly STUN_TICKS', () => {
    const sim = run();
    const speed = () => sim.stats.get('player.moveSpeed', 1);
    let stunnedAt = -1;
    for (let i = 0; i < FIRST_LAUGH + FALL_TICKS + 5 && stunnedAt < 0; i++) {
      sim.tick({ moveX: 0, moveZ: 0 });
      if (speed() === 0) stunnedAt = sim.clock.tick;
    }
    expect(stunnedAt).toBe(FIRST_LAUGH + FALL_TICKS);
    sim.advance(STUN_TICKS - 1);
    expect(speed()).toBe(0);
    sim.advance(1);
    expect(speed()).toBeGreaterThan(0);
  });

  it('letters only stand on walkable ground, off the start and the kept ways, and never overlap (40 cave seeds)', () => {
    for (let seed = 0; seed < 40; seed++) {
      const sim = run(seed);
      const kept = nearProtected(sim.world);
      const base = sim.world.obstacles.length;
      const { grid, spawn } = sim.world;
      for (let k = 0; k < 40 * 60; k++) {
        // Wander about so the words land all over the cave.
        const a = Math.floor(k / 90) * 2.1 + seed;
        sim.tick({ moveX: Math.cos(a), moveZ: Math.sin(a) });
        const letters = sim.world.obstacles.slice(base).filter((o) => o.r === LETTER_RADIUS);
        for (const l of letters) {
          const i = grid.worldToIndex(l.x, l.z);
          expect(kept.has(i), `seed ${seed}`).toBe(false);
          expect(Math.hypot(l.x - spawn.x, l.z - spawn.z)).toBeGreaterThanOrEqual(1.5);
        }
        for (let i = 0; i < letters.length; i++) {
          for (let j = i + 1; j < letters.length; j++) {
            const p = letters[i];
            const q = letters[j];
            if (!p || !q) continue;
            expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThanOrEqual(2 * LETTER_RADIUS);
          }
        }
      }
    }
  });

  it('letters stand on the ledge but never shut it: all he could reach stays in reach', () => {
    let stood = 0;
    for (let seed = 0; seed < 10; seed++) {
      const { world } = run(seed);
      const { grid, cave, spawn } = world;
      if (!cave) throw new Error('no cave');
      const laughter = new Laughter(world, createRng(seed));
      const obstacles = [...world.obstacles];
      const open = bridgesReach(world, false, obstacles);
      const lying = new Map<number, Obstacle>();
      for (let tick = 1; tick < 90 * 60; tick++) {
        const p = grid.pos(cave.path[Math.floor(tick / 15) % cave.path.length] ?? 0);
        const c = grid.tileCenter(p.x, p.z);
        const now = [...obstacles, ...lying.values()];
        const step = laughter.step({ ...c, y: heightAt(world, c.x, c.z) }, now, tick);
        for (const l of step.gone) lying.delete(l.id);
        for (const l of step.landed) {
          lying.set(l.id, { x: l.x, z: l.z, r: LETTER_RADIUS });
          stood++;
        }
        if (step.landed.length === 0) continue;
        const all = [...obstacles, ...lying.values()];
        const free = passableMask(grid, all);
        const reach = reachable(grid, free, spawn, heightStep(world));
        for (const i of cave.path) {
          if (open[i] && free[i]) expect(reach[i], `seed ${seed} tick ${tick}`).toBe(1);
        }
      }
    }
    expect(stood).toBeGreaterThan(50);
  });

  it('going back to the start ends the stun', () => {
    const sim = run();
    sim.advance(FIRST_LAUGH + FALL_TICKS);
    expect(sim.stats.get('player.moveSpeed', 1)).toBe(0);
    sim.respawn('manual');
    sim.advance(1);
    expect(sim.stats.get('player.moveSpeed', 1)).toBeGreaterThan(0);
  });

  it('leaves nothing behind when switched off', () => {
    const sim = run();
    const obstacles = sim.world.obstacles.length;
    const hooks = sim.tickHookCount();
    const listeners = sim.events.listenerCount();
    const spot = openSpot(sim.world);
    sim.advance(FIRST_LAUGH - 1);
    sim.teleport(spot.x, spot.z);
    sim.advance(FALL_TICKS + 2 * WORD_GAP + 5);
    expect(sim.world.obstacles.length).toBeGreaterThan(obstacles);
    sim.rules.deactivate(ID);
    expect(sim.world.obstacles).toHaveLength(obstacles);
    expect(sim.tickHookCount()).toBe(hooks - 1);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.events.listenerCount()).toBe(listeners - 2);
  });
});

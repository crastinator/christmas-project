import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { canReach, passableMask, reachable } from '../../nav/reach';
import { Simulation } from '../../sim/simulation';
import { DISRUPTIONS } from '..';
import {
  GOAL_LENGTH,
  layOutGrove,
  LIGHTS,
  NEXT_PAUSE,
  SHOW_GAP,
  SHOW_LEAD,
  SHOW_ON,
  Simon,
  START_LENGTH,
  TOUCH_REACH,
  WRONG_PAUSE,
} from './logic';
import rule from '.';

const ID = rule.id;
const TREE = `${ID}/tree:`;

function run(seed = 12345, globeIndex = 1, rules = [rule]): Simulation {
  return new Simulation({ seed, globeIndex, rules, activeRules: rules.map((r) => r.id) });
}

/** Runs the show to its end and returns the order the trees lit up in. */
function watch(simon: Simon): number[] {
  const seen: number[] = [];
  let last = -1;
  while (simon.phase !== 'input') {
    simon.step(true);
    if (simon.lit !== last && simon.lit >= 0) seen.push(simon.lit);
    last = simon.lit;
  }
  return seen;
}

describe('trukdis-15 Simon', () => {
  it('waits for the elf, then shows 2 trees: 0.5 s lead, each lit 0.6 s with 0.25 s dark', () => {
    const simon = new Simon(createRng(1));
    for (let i = 0; i < 100; i++) simon.step(false);
    expect(simon.phase).toBe('idle');
    simon.step(true);
    expect(simon.phase).toBe('show');
    expect(simon.length).toBe(START_LENGTH);
    const lit: number[] = [];
    for (let i = 0; i < SHOW_LEAD + START_LENGTH * (SHOW_ON + SHOW_GAP); i++) {
      lit.push(simon.lit);
      simon.step(true);
    }
    expect(simon.phase).toBe('input');
    // Lead dark, then exactly SHOW_ON lit ticks per tree.
    expect(lit.slice(0, SHOW_LEAD).every((l) => l === -1)).toBe(true);
    expect(lit.filter((l) => l >= 0)).toHaveLength(START_LENGTH * SHOW_ON);
    expect(lit[SHOW_LEAD]).toBe(simon.sequence[0]);
    expect(lit[SHOW_LEAD + SHOW_ON + SHOW_GAP]).toBe(simon.sequence[1]);
  });

  it('each right round adds one tree to the same sequence, up to 5, then opens', () => {
    const simon = new Simon(createRng(2));
    simon.step(true);
    for (let len = START_LENGTH; len <= GOAL_LENGTH; len++) {
      const before = [...simon.sequence];
      watch(simon);
      expect(simon.length).toBe(len);
      for (let k = 0; k < len; k++) {
        const result = simon.touch(simon.sequence[k] ?? -1, 0);
        expect(result).toBe(k === len - 1 && len === GOAL_LENGTH ? 'open' : 'right');
      }
      if (len === GOAL_LENGTH) break;
      expect(simon.phase).toBe('next');
      expect(simon.sequence.slice(0, len)).toEqual(before);
      expect(simon.length).toBe(len + 1);
      for (let i = 0; i < NEXT_PAUSE; i++) simon.step(true);
      expect(simon.phase).toBe('show');
    }
    expect(simon.phase).toBe('open');
  });

  it('a wrong touch starts everything over from 2 trees after 1.5 s', () => {
    const simon = new Simon(createRng(3));
    simon.step(true);
    watch(simon);
    simon.touch(simon.sequence[0] ?? -1, 0);
    simon.touch(simon.sequence[1] ?? -1, 0);
    watch(simon);
    expect(simon.length).toBe(START_LENGTH + 1);
    const wrong = ((simon.sequence[0] ?? 0) + 1) % LIGHTS;
    expect(simon.touch(wrong, 0)).toBe('wrong');
    for (let i = 0; i < WRONG_PAUSE - 1; i++) simon.step(true);
    expect(simon.phase).toBe('wrong');
    simon.step(true);
    expect(simon.phase).toBe('show');
    expect(simon.length).toBe(START_LENGTH);
  });
});

describe('trukdis-15 grove', () => {
  it('locks a doorway with 4 spruces by it, each touchable from the start with the way shut (100 forest seeds)', () => {
    for (let seed = 0; seed < 100; seed++) {
      const world = run(seed).world;
      const grove = layOutGrove(world, createRng(seed));
      if (!grove) throw new Error(`no grove for seed ${seed}`);
      expect(grove.trees).toHaveLength(LIGHTS);
      const shut = reachable(
        world.grid,
        passableMask(world.grid, [...world.obstacles, grove.barrier]),
        world.spawn,
      );
      for (const t of grove.trees) {
        expect(canReach(world.grid, shut, t, TOUCH_REACH - 0.15), `seed ${seed}`).toBe(true);
      }
      // It really locks something: a doorstep the elf could reach before is now out of reach.
      const open = reachable(world.grid, passableMask(world.grid, world.obstacles), world.spawn);
      const door = world.houses.find(
        (h) => Math.hypot(h.door.x - grove.barrier.x, h.door.z - grove.barrier.z) < 0.01,
      );
      if (!door) throw new Error(`barrier not on a door for seed ${seed}`);
      expect(canReach(world.grid, open, door.door, 1.35)).toBe(true);
      expect(canReach(world.grid, shut, door.door, 1.35), `seed ${seed}`).toBe(false);
    }
  });

  it('never picks a spruce #11 has frozen', () => {
    const ice = DISRUPTIONS.find((d) => d.id === 'trukdis-11');
    if (!ice) throw new Error('no #11');
    for (let seed = 0; seed < 20; seed++) {
      const sim = run(seed, 1, [ice, rule]);
      const trees = [...sim.interactions.all()].filter((it) => it.id.startsWith(TREE));
      for (const t of trees) expect(sim.zones.any(t.x, t.z, 'ice-spell')).toBe(false);
    }
  });
});

describe('trukdis-15 in the game', () => {
  /**
   * The rule's Simon draws from its own fork only when a round starts and on right touches, so a
   * mirror on the same fork fed the same touches holds the same sequence.
   */
  function mirror(sim: Simulation): Simon {
    const m = new Simon(sim.rng.fork(`rule:${ID}`).fork('simon'));
    m.step(true);
    return m;
  }

  function touch(sim: Simulation, i: number): void {
    const tree = [...sim.interactions.all()].find((it) => it.id === `${TREE}${i}`);
    if (!tree) throw new Error(`no tree ${i}`);
    sim.teleport(tree.x, tree.z);
    sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
  }

  const listening = (sim: Simulation) =>
    [...sim.interactions.all()].filter((it) => it.id.startsWith(TREE) && it.enabled()).length ===
    LIGHTS;

  function waitForTouches(sim: Simulation): void {
    for (let i = 0; i < 600 && !listening(sim); i++) sim.advance(1);
    expect(listening(sim)).toBe(true);
  }

  it('touching the sequences right, 2 up to 5 trees, opens the way', () => {
    const sim = run();
    const shut = sim.world.obstacles.length;
    expect(listening(sim)).toBe(false);
    const first = [...sim.interactions.all()].find((it) => it.id.startsWith(TREE));
    if (!first) throw new Error('no tree');
    sim.teleport(first.x, first.z);
    const m = mirror(sim);
    for (let len = START_LENGTH; len <= GOAL_LENGTH; len++) {
      waitForTouches(sim);
      expect(sim.world.obstacles.length).toBe(shut);
      expect(m.length).toBe(len);
      for (const tree of [...m.sequence]) {
        touch(sim, tree);
        m.touch(tree, 0);
      }
    }
    expect(sim.world.obstacles.length).toBe(shut - 1);
    // Open for good: the trees take no more touches.
    sim.advance(600);
    expect(listening(sim)).toBe(false);
  });

  it('a wrong touch keeps the way shut and starts over from 2 trees', () => {
    const sim = run();
    const shut = sim.world.obstacles.length;
    const first = [...sim.interactions.all()].find((it) => it.id.startsWith(TREE));
    if (!first) throw new Error('no tree');
    sim.teleport(first.x, first.z);
    const m = mirror(sim);
    waitForTouches(sim);
    const wrong = ((m.sequence[0] ?? 0) + 1) % LIGHTS;
    touch(sim, wrong);
    m.touch(wrong, 0);
    expect(listening(sim)).toBe(false);
    for (let i = 0; i < WRONG_PAUSE; i++) m.step(true);
    waitForTouches(sim);
    expect(m.length).toBe(START_LENGTH);
    expect(sim.world.obstacles.length).toBe(shut);
  });

  it('does nothing without a forest and leaves nothing behind when switched off', () => {
    for (const globe of [3, 4]) {
      const sim = run(1, globe);
      expect([...sim.interactions.all()].some((it) => it.id.startsWith(TREE))).toBe(false);
    }
    const sim = run();
    const obstacles = sim.world.obstacles.length;
    const hooks = sim.tickHookCount();
    sim.advance(10);
    sim.rules.deactivate(ID);
    expect(sim.world.obstacles).toHaveLength(obstacles - 1);
    expect(sim.tickHookCount()).toBe(hooks - 1);
    expect([...sim.interactions.all()].some((it) => it.id.startsWith(TREE))).toBe(false);
  });
});

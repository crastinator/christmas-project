import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { solveGoal, waitForShake } from '../../debug/autoplay';
import type { Action } from '../../input/actions';
import { Simulation } from '../../sim/simulation';
import type { Glade } from '../../world/types';
import { DISRUPTIONS } from '..';
import {
  ENTER_TICKS,
  INTRO_TICKS,
  NEXT_PAUSE,
  ROUNDS,
  SHOW_GAP,
  SHOW_LEAD,
  SHOW_ON,
  Spell,
  SPRUCES,
  TOUCH_LOCK,
  TOUCH_REACH,
  WIN_TICKS,
  WRONG_PAUSE,
} from './logic';
import rule from '.';

const ID = rule.id;

/** A spell past its first scene, begun, with the camera in place. */
function begun(seed = 1): Spell {
  const spell = new Spell(createRng(seed));
  spell.discover();
  spell.skip();
  spell.begin();
  wait(spell, ENTER_TICKS);
  return spell;
}

function wait(spell: Spell, ticks: number): void {
  for (let i = 0; i < ticks; i++) spell.step();
}

/** Runs the show to its end; what is lit on every tick of it. */
function watch(spell: Spell): number[] {
  expect(spell.phase).toBe('show');
  const lit: number[] = [];
  while (spell.phase === 'show') {
    lit.push(spell.lit);
    spell.step();
  }
  return lit;
}

/** Touches this round's spruces in order, letting each touch settle. */
function repeat(spell: Spell, count = spell.length): (string | null)[] {
  return spell.order.slice(0, count).map((tree) => {
    const result = spell.touch(tree);
    if (spell.phase === 'input') wait(spell, TOUCH_LOCK);
    return result;
  });
}

const wrongFor = (spell: Spell): number => ((spell.order[spell.entered] ?? 0) + 1) % SPRUCES;

describe('trukdis-15 spell', () => {
  it('shows 2 spruces: 1 s lead, each lit 1 s with 0.4 s dark, then waits for ever', () => {
    const spell = begun();
    const [a = -1, b = -1] = spell.order;
    const run = (tree: number, ticks: number) => Array.from({ length: ticks }, () => tree);
    expect([SHOW_LEAD, SHOW_ON, SHOW_GAP]).toEqual([60, 60, 24]);
    expect(watch(spell)).toEqual([...run(-1, 60), ...run(a, 60), ...run(-1, 24), ...run(b, 60)]);
    wait(spell, 60 * 600);
    expect(spell.phase).toBe('input');
  });

  it('each round shows the same order one spruce longer, 2 → 3 → 4, every spruce once', () => {
    for (let seed = 0; seed < 30; seed++) {
      const spell = begun(seed);
      expect([...spell.order].sort()).toEqual([0, 1, 2, 3]);
      for (let round = 0; round < ROUNDS; round++) {
        expect(spell.length).toBe(2 + round);
        const shown = watch(spell).filter((l, i, all) => l >= 0 && l !== all[i - 1]);
        expect(shown).toEqual(spell.order.slice(0, 2 + round));
        const last = repeat(spell).at(-1);
        expect(last).toBe(round === ROUNDS - 1 ? 'open' : 'round');
        expect(spell.round).toBe(round + 1);
        if (round < ROUNDS - 1) wait(spell, NEXT_PAUSE);
      }
      expect(spell.phase).toBe('win');
      wait(spell, WIN_TICKS);
      expect(spell.phase).toBe('open');
    }
  });

  it('a mistake on the very last touch starts over after 2 s, with the same first two', () => {
    const spell = begun();
    const order = [...spell.order];
    for (let round = 0; round < ROUNDS - 1; round++) {
      watch(spell);
      repeat(spell);
      wait(spell, NEXT_PAUSE);
    }
    watch(spell);
    repeat(spell, 3);
    expect(spell.touch(wrongFor(spell))).toBe('wrong');
    expect(spell.round).toBe(0);
    wait(spell, WRONG_PAUSE - 1);
    expect(spell.phase).toBe('wrong');
    wait(spell, 1);
    expect(WRONG_PAUSE).toBe(120);
    expect(spell.length).toBe(2);
    expect(new Set(watch(spell))).toEqual(new Set([-1, order[0], order[1]]));
    expect(spell.order).toEqual(order);
  });

  it('watching again keeps the rounds done and starts this round over', () => {
    const spell = begun();
    watch(spell);
    repeat(spell);
    wait(spell, NEXT_PAUSE);
    watch(spell);
    repeat(spell, 2);
    spell.replay();
    expect(spell.round).toBe(1);
    expect(spell.length).toBe(3);
    watch(spell);
    expect(spell.entered).toBe(0);
    // Only while answering: never in the middle of a show.
    repeat(spell);
    spell.replay();
    expect(spell.phase).toBe('next');
  });

  it('a double press is not a mistake, and presses outside the answer do not count', () => {
    const spell = begun();
    const [first = -1] = spell.order;
    expect(spell.touch(first)).toBeNull();
    watch(spell);
    expect(spell.touch(first)).toBe('right');
    for (let i = 0; i < TOUCH_LOCK; i++) {
      expect(spell.touch(first)).toBeNull();
      spell.step();
    }
    expect(spell.entered).toBe(1);
    expect(spell.phase).toBe('input');
  });

  it('leaving is not a mistake: it starts from two again, without the first scene', () => {
    const spell = begun();
    watch(spell);
    repeat(spell);
    spell.leave();
    expect(spell.phase).toBe('ready');
    expect(spell.round).toBe(0);
    spell.discover();
    expect(spell.phase).toBe('ready');
    spell.begin();
    wait(spell, ENTER_TICKS);
    expect(spell.length).toBe(2);
  });
});

function run(seed = 12345, rules = [rule]): Simulation {
  return new Simulation({ seed, rules, activeRules: rules.map((r) => r.id) });
}

function gladeOf(sim: Simulation): Glade {
  const glade = sim.world.sites?.glade;
  if (!glade) throw new Error('no glade');
  return glade;
}

function press(sim: Simulation, action: Action): void {
  sim.tick({ moveX: 0, moveZ: 0, pressed: new Set([action]) });
}

const begins = (sim: Simulation) => sim.interactions.get(`${ID}/begin`)?.enabled() ?? false;
const listens = (sim: Simulation) => sim.interactions.get(`${ID}/tree:0`)?.enabled() ?? false;

/** Listens in on the show: the spruces lit, as the player sees them. */
function listen(sim: Simulation): number[] {
  const seen: number[] = [];
  sim.events.on('glade:lit', (e) => seen.push(e.tree));
  return seen;
}

/** Walks into the glade, skips the first scene and begins. */
function begin(sim: Simulation): void {
  const { centre } = gladeOf(sim);
  waitForShake(sim);
  sim.teleport(centre.x, centre.z);
  sim.advance(1);
  expect(sim.stage?.mode).toBe('scene');
  press(sim, 'cancel');
  expect(sim.stage).toBeNull();
  press(sim, 'interact');
  expect(sim.stage?.mode).toBe('watch');
}

function touch(sim: Simulation, i: number): void {
  const tree = sim.interactions.get(`${ID}/tree:${i}`);
  if (!tree) throw new Error(`no spruce ${i}`);
  sim.teleport(tree.x, tree.z);
  press(sim, 'interact');
  sim.advance(TOUCH_LOCK);
}

function answer(sim: Simulation, seen: number[], rounds = ROUNDS): void {
  for (let round = 0; round < rounds; round++) {
    seen.length = 0;
    for (let i = 0; i < 1000 && !listens(sim); i++) sim.advance(1);
    expect(seen).toHaveLength(2 + round);
    for (const tree of [...seen]) touch(sim, tree);
  }
}

describe('trukdis-15 in the game', () => {
  it('finding the glade only shows it; the show begins when the player asks', () => {
    const sim = run();
    const seen = listen(sim);
    sim.advance(300);
    expect(sim.stage).toBeNull();
    const { centre } = gladeOf(sim);
    sim.teleport(centre.x, centre.z);
    sim.advance(INTRO_TICKS + 2);
    expect(sim.stage).toBeNull();
    expect(begins(sim)).toBe(true);
    sim.advance(1200);
    expect(seen).toEqual([]);
    // Once per globe.
    sim.teleport(sim.world.spawn.x, sim.world.spawn.z);
    sim.advance(10);
    sim.teleport(centre.x, centre.z);
    sim.advance(10);
    expect(sim.stage).toBeNull();
  });

  it('asked for while a shake is coming, the show begins right after it, if he is still there', () => {
    for (const stays of [true, false]) {
      const sim = run();
      const { centre } = gladeOf(sim);
      waitForShake(sim);
      sim.teleport(centre.x, centre.z);
      sim.advance(1);
      press(sim, 'cancel');
      expect(begins(sim)).toBe(true);
      sim.shake.force('snow-settle');
      sim.advance(1);
      press(sim, 'interact');
      expect(sim.stage).toBeNull();
      if (!stays) sim.teleport(sim.world.spawn.x, sim.world.spawn.z);
      for (let i = 0; i < 900 && sim.shake.phase !== 'idle'; i++) sim.advance(1);
      if (stays) sim.teleport(centre.x, centre.z);
      sim.advance(2);
      expect(sim.stage?.mode ?? null).toBe(stays ? 'watch' : null);
    }
  });

  it('three rounds open the way for good, also with a present in his arms', () => {
    const sim = run();
    const glade = gladeOf(sim);
    solveGoal(sim, 'lights');
    const present = sim.interactions.get('presents/present:0');
    if (!present) throw new Error('no present');
    sim.teleport(present.x, present.z);
    press(sim, 'interact');
    expect(sim.goals?.carrying()).toBe(true);
    const shut = sim.world.obstacles.length;
    const seen = listen(sim);
    begin(sim);
    answer(sim, seen);
    expect(sim.world.obstacles).toHaveLength(shut - glade.barrier.length);
    expect(sim.stage?.mode).toBe('scene');
    sim.advance(WIN_TICKS);
    expect(sim.stage).toBeNull();
    expect(sim.goals?.carrying()).toBe(true);
    sim.advance(600);
    expect(begins(sim) || listens(sim)).toBe(false);
    solveGoal(sim, 'presents');
    solveGoal(sim, 'bells');
    expect(sim.goals?.collected()).toBe(3);
  });

  it('a mistake costs nothing but the rounds, and keeps the way shut', () => {
    const sim = run();
    const shut = sim.world.obstacles.length;
    const seen = listen(sim);
    begin(sim);
    answer(sim, seen, 1);
    seen.length = 0;
    for (let i = 0; i < 1000 && !listens(sim); i++) sim.advance(1);
    const first = [...seen];
    touch(sim, first[1] ?? -1);
    expect(listens(sim)).toBe(false);
    seen.length = 0;
    for (let i = 0; i < 1000 && !listens(sim); i++) sim.advance(1);
    expect(seen).toEqual(first.slice(0, 2));
    expect(sim.hearts).toBe(3);
    expect(sim.world.obstacles).toHaveLength(shut);
  });

  it('Esc, walking off and the pause menu all give the globe back', () => {
    for (const leave of [
      (sim: Simulation) => {
        press(sim, 'cancel');
      },
      (sim: Simulation) => {
        sim.teleport(-sim.player.x, -sim.player.z);
        sim.advance(1);
      },
      (sim: Simulation) => {
        sim.respawn('manual');
        sim.advance(1);
      },
    ]) {
      const sim = run();
      begin(sim);
      sim.advance(30);
      leave(sim);
      expect(sim.stage).toBeNull();
      const { x } = sim.player;
      sim.advance(5, { moveX: 1, moveZ: 0 });
      expect(sim.player.x).toBeGreaterThan(x);
    }
  });

  it('the elf only ever reaches one spruce (100 seeds)', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { trees } = gladeOf(run(seed, []));
      expect(trees).toHaveLength(SPRUCES);
      trees.forEach((a, i) => {
        for (const b of trees.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(TOUCH_REACH * 2);
        }
      });
    }
  });

  it('#11 and #18 wait while the elf thinks, and go on afterwards', () => {
    const rules = DISRUPTIONS.filter((d) => d.activation?.globes.includes(1));
    expect(rules.map((r) => r.id)).toEqual(['trukdis-11', 'trukdis-15', 'trukdis-18']);
    for (let seed = 0; seed < 20; seed++) {
      const sim = run(seed, rules);
      begin(sim);
      const at = { x: sim.player.x, z: sim.player.z };
      sim.advance(60 * 60);
      expect(sim.stats.get('player.moveSpeed', 1), `seed ${seed}`).toBe(4);
      expect(sim.player).toMatchObject(at);
      press(sim, 'cancel');
      // Standing still in the open: the dog comes for the boot as it always does.
      let slowed = false;
      for (let i = 0; i < 60 * 60 && !slowed; i++) {
        sim.advance(1);
        slowed = sim.stats.get('player.moveSpeed', 1) < 4;
      }
      expect(slowed, `seed ${seed}`).toBe(true);
    }
  });

  it('does nothing without a glade and leaves nothing behind when switched off', () => {
    for (const globeIndex of [2, 3, 4]) {
      const sim = new Simulation({ seed: 1, globeIndex, rules: [rule], activeRules: [ID] });
      expect(sim.tickHookCount()).toBe(0);
    }
    const plain = run(12345, []);
    const sim = run();
    begin(sim);
    sim.advance(10);
    sim.rules.deactivate(ID);
    expect(sim.stage).toBeNull();
    expect(sim.world.obstacles).toHaveLength(plain.world.obstacles.length);
    expect(sim.tickHookCount()).toBe(0);
    expect(sim.events.listenerCount()).toBe(plain.events.listenerCount());
    expect([...sim.interactions.all()].some((it) => it.id.startsWith(ID))).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { Simulation } from '../../sim/simulation';
import type { Point } from '../../world/types';
import {
  FREEZE_TICKS,
  IceSpell,
  NEEDLE_RANGE,
  NEEDLE_SPEED,
  NEEDLES,
  REST_TICKS,
  SPELL_TAG,
  STUN_TICKS,
  TRIGGER,
  pickTrees,
  type SpellTree,
} from './logic';
import rule from '.';

const ID = rule.id;

function run(seed = 12345, globeIndex = 1): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

const tree = (x = 0, z = 0): SpellTree => ({
  x,
  z,
  index: 0,
  state: 'idle',
  left: 0,
  volleys: 0,
  thaws: 0,
});

describe('trukdis-11 logic', () => {
  it('a passing elf wakes a tree: it freezes for FREEZE_TICKS, then fires NEEDLES, one at him', () => {
    const t = tree();
    const spell = new IceSpell([t]);
    const far: Point = { x: TRIGGER + 0.5, z: 0 };
    spell.step(far, []);
    expect(t.state).toBe('idle');
    const elf: Point = { x: 2, z: 0 };
    spell.step(elf, []);
    expect(t.state).toBe('freezing');
    for (let i = 1; i < FREEZE_TICKS; i++) spell.step(far, []);
    expect(spell.needles).toHaveLength(0);
    // It aims at where he stands when it fires, not where he was.
    const aimAt: Point = { x: 0, z: 3 };
    spell.step(aimAt, []);
    expect(t.state).toBe('frozen');
    expect(t.volleys).toBe(1);
    expect(spell.needles).toHaveLength(NEEDLES);
    const straight = spell.needles.filter((n) => Math.abs(n.dx) < 1e-9 && n.dz > 0.999);
    expect(straight).toHaveLength(1);
  });

  it('a needle hits an elf who stands still and pushes him away; one who steps aside is missed', () => {
    const still = new IceSpell([tree()]);
    const elf: Point = { x: 2, z: 0 };
    let hit: { vx: number; vz: number } | null = null;
    for (let i = 0; i < FREEZE_TICKS + 40 && !hit; i++) hit = still.step(elf, []);
    expect(hit).not.toBeNull();
    expect(hit?.vx).toBeGreaterThan(0);

    const dodge = new IceSpell([tree()]);
    const moving: Point = { x: 2, z: 0 };
    let missed = true;
    for (let i = 0; i < FREEZE_TICKS + 60; i++) {
      // After the warning he walks sideways at 4 m/s.
      if (i >= FREEZE_TICKS) moving.z += 4 / 60;
      if (dodge.step(moving, [])) missed = false;
    }
    expect(missed).toBe(true);
  });

  it('a volley hits once, though the elf stands where its needles are close together', () => {
    const spell = new IceSpell([tree()]);
    const elf: Point = { x: 0.45, z: 0 };
    let hits = 0;
    let pushed: { vx: number; vz: number } | null = null;
    for (let i = 0; i <= FREEZE_TICKS + 60; i++) {
      const hit = spell.step(elf, []);
      if (!hit) continue;
      hits++;
      pushed ??= hit;
    }
    expect(hits).toBe(1);
    // By the one aimed at him, not by a neighbour that came as close.
    expect(pushed?.vx).toBeGreaterThan(3.99);
  });

  it('passes under an elf in the air', () => {
    const spell = new IceSpell([tree()]);
    for (let i = 0; i <= FREEZE_TICKS + 60; i++) {
      expect(spell.step({ x: 2, z: 0, airborne: true }, [])).toBeNull();
    }
  });

  it('needles stop where the walkable ground ends, but do come out of the forest', () => {
    // The tree stands off the floor, which runs from x = 0.5 to 2.
    const spell = new IceSpell([tree()], Infinity, (x) => x >= 0.5 && x <= 2);
    const away: Point = { x: 2, z: 0 };
    for (let i = 0; i <= FREEZE_TICKS; i++) spell.step(away, []);
    const aimed = spell.needles.find((n) => n.dx > 0.999);
    if (!aimed) throw new Error('no needle');
    for (let i = 0; i < 60 && spell.needles.includes(aimed); i++) spell.step({ x: 50, z: 50 }, []);
    expect(aimed.x).toBeGreaterThan(2);
    expect(aimed.x).toBeLessThan(2 + (2 * NEEDLE_SPEED) / 60);
  });

  it('needles fly NEEDLE_SPEED, melt after NEEDLE_RANGE or on an obstacle', () => {
    const spell = new IceSpell([tree()]);
    const away: Point = { x: 2, z: 0 };
    // The waking tick, then FREEZE_TICKS of freezing.
    for (let i = 0; i <= FREEZE_TICKS; i++) spell.step(away, []);
    const gone: Point = { x: 50, z: 50 };
    const n = spell.needles[0];
    if (!n) throw new Error('no needle');
    // A needle already flies on the tick it is fired.
    const step = NEEDLE_SPEED / 60;
    expect(Math.hypot(n.x, n.z)).toBeCloseTo(step, 9);
    const ticks = Math.ceil(NEEDLE_RANGE / step - 1e-9);
    for (let i = 1; i < ticks - 1; i++) spell.step(gone, []);
    expect(Math.hypot(n.x, n.z)).toBeCloseTo((ticks - 1) * step, 9);
    expect(spell.needles).toHaveLength(NEEDLES);
    spell.step(gone, []);
    expect(spell.needles).toHaveLength(0);

    const rimmed = new IceSpell([tree()], 0.5);
    for (let i = 0; i <= FREEZE_TICKS; i++) rimmed.step(away, []);
    for (let i = 0; i < 4; i++) rimmed.step(gone, []);
    expect(rimmed.needles).toHaveLength(0);

    // The tree's own trunk (or a rock it grows by) does not stop its needles.
    const trunk = new IceSpell([tree()]);
    for (let i = 0; i <= FREEZE_TICKS; i++) trunk.step(away, [{ x: 0, z: 0, r: 0.6 }]);
    trunk.step(gone, [{ x: 0, z: 0, r: 0.6 }]);
    expect(trunk.needles).toHaveLength(NEEDLES);

    const walled = new IceSpell([tree()]);
    for (let i = 0; i <= FREEZE_TICKS; i++) walled.step(away, []);
    // A rock just beside the tree, in the way of the needle aimed at the elf (+x).
    walled.step(gone, [{ x: 0.35, z: 0, r: 0.15 }]);
    expect(walled.needles).toHaveLength(NEEDLES - 1);
    expect(walled.needles.some((n) => n.dx > 0.999)).toBe(false);
  });

  it('a frozen tree rests REST_TICKS before it can wake again', () => {
    const t = tree();
    const spell = new IceSpell([t]);
    const near: Point = { x: 1, z: 0 };
    for (let i = 0; i < FREEZE_TICKS; i++) spell.step({ x: 9, z: 9 }, []);
    // Never woken: it only freezes with the elf near.
    expect(t.state).toBe('idle');
    spell.step(near, []);
    for (let i = 0; i < FREEZE_TICKS; i++) spell.step({ x: 9, z: 9 }, []);
    expect(t.state).toBe('frozen');
    for (let i = 0; i < REST_TICKS - 1; i++) spell.step(near, []);
    expect(t.state).toBe('frozen');
    spell.step({ x: 9, z: 9 }, []);
    expect(t.state).toBe('idle');
  });

  it('enchants trees by the paths, spread out and away from the start (100 forest seeds)', () => {
    for (let seed = 0; seed < 100; seed++) {
      const world = run(seed).world;
      const trees = pickTrees(world, createRng(seed));
      expect(trees.length, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      for (const t of trees) {
        expect(Math.hypot(t.x - world.spawn.x, t.z - world.spawn.z)).toBeGreaterThan(TRIGGER);
      }
    }
  });
});

describe('trukdis-11 in the game', () => {
  it('a needle stuns the elf for STUN_TICKS and knocks him back', () => {
    const sim = run();
    const zone = sim.zones.all(SPELL_TAG)[0];
    if (zone?.shape.kind !== 'circle') throw new Error('no enchanted tree');
    const t = zone.shape;
    const d = Math.hypot(t.x, t.z) || 1;
    // Stand 1.5 m from the tree towards the middle of the globe and wait.
    const x = t.x - (t.x / d) * 1.5;
    const z = t.z - (t.z / d) * 1.5;
    sim.teleport(x, z);
    const speed = () => sim.stats.get('player.moveSpeed', 1);
    expect(speed()).toBeGreaterThan(0);
    let stunnedAt = -1;
    for (let i = 0; i < FREEZE_TICKS + 30 && stunnedAt < 0; i++) {
      sim.tick({ moveX: 0, moveZ: 0 });
      if (speed() === 0) stunnedAt = sim.clock.tick;
    }
    expect(stunnedAt).toBeGreaterThan(0);
    const moved = Math.hypot(sim.player.x - x, sim.player.z - z);
    sim.advance(STUN_TICKS - 1);
    expect(speed()).toBe(0);
    expect(Math.hypot(sim.player.x - x, sim.player.z - z)).toBeGreaterThan(moved);
    sim.advance(1);
    expect(speed()).toBeGreaterThan(0);
  });

  it('holds the elf for exactly one second', () => {
    expect(STUN_TICKS / 60).toBe(1);
  });

  it('tells when a tree freezes, fires, hits and loses its ice', () => {
    const sim = run();
    const zone = sim.zones.all(SPELL_TAG)[0];
    if (zone?.shape.kind !== 'circle') throw new Error('no enchanted tree');
    const t = zone.shape;
    const log: string[] = [];
    for (const key of ['ice:freeze', 'ice:volley', 'ice:thaw'] as const) {
      sim.events.on(key, (e) => {
        if (e.x === t.x && e.z === t.z) log.push(key);
      });
    }
    sim.events.on('ice:hit', () => log.push('ice:hit'));
    const d = Math.hypot(t.x, t.z) || 1;
    sim.teleport(t.x - (t.x / d) * 1.5, t.z - (t.z / d) * 1.5);
    sim.advance(FREEZE_TICKS + 30);
    expect(log).toEqual(['ice:freeze', 'ice:volley', 'ice:hit']);
    sim.teleport(sim.world.spawn.x, sim.world.spawn.z);
    sim.advance(REST_TICKS);
    expect(log.at(-1)).toBe('ice:thaw');
    // Done beside a frozen spruce: its ice falls off then, and once.
    sim.teleport(t.x - (t.x / d) * 1.5, t.z - (t.z / d) * 1.5);
    sim.advance(FREEZE_TICKS + 5);
    log.length = 0;
    sim.events.emit('globe:complete', {});
    sim.advance(5);
    expect(log).toEqual(['ice:thaw']);
  });

  it('back at the start he can walk at once, and nothing is left flying or freezing', () => {
    const sim = run();
    const zone = sim.zones.all(SPELL_TAG)[0];
    if (zone?.shape.kind !== 'circle') throw new Error('no enchanted tree');
    const t = zone.shape;
    const d = Math.hypot(t.x, t.z) || 1;
    const speed = () => sim.stats.get('player.moveSpeed', 1);
    const log: string[] = [];
    for (const key of ['ice:thaw', 'ice:volley'] as const) {
      sim.events.on(key, () => log.push(key));
    }
    sim.teleport(t.x - (t.x / d) * 1.5, t.z - (t.z / d) * 1.5);
    sim.advance(FREEZE_TICKS - 5);
    sim.respawn('hazard');
    sim.advance(FREEZE_TICKS);
    expect(log).toEqual(['ice:thaw']);
    sim.teleport(t.x - (t.x / d) * 1.5, t.z - (t.z / d) * 1.5);
    for (let i = 0; i < FREEZE_TICKS + 30 && speed() > 0; i++) sim.advance(1);
    expect(speed()).toBe(0);
    sim.respawn('hazard');
    sim.advance(1);
    expect(speed()).toBeGreaterThan(0);
  });

  it('lifts the spell when the globe is done: trees calm down and never wake', () => {
    const t = tree();
    const spell = new IceSpell([t]);
    const near: Point = { x: 1, z: 0 };
    for (let i = 0; i <= FREEZE_TICKS; i++) spell.step(near, []);
    spell.calm();
    expect(spell.needles).toHaveLength(0);
    for (let i = 0; i < REST_TICKS * 2; i++) expect(spell.step(near, [])).toBeNull();
    expect(t.state).toBe('calm');
    expect(t.volleys).toBe(1);
  });

  it('does nothing in globes without trees and leaves nothing behind when switched off', () => {
    for (const globe of [3, 4]) {
      const sim = run(1, globe);
      sim.advance(600, { moveX: 1, moveZ: 0.3 });
    }
    const sim = run();
    const hooks = sim.tickHookCount();
    const goalListeners = new Simulation({ seed: 1, rules: [] }).events.listenerCount();
    sim.advance(10);
    sim.rules.deactivate(ID);
    expect(sim.tickHookCount()).toBe(hooks - 1);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.zones.all(SPELL_TAG)).toHaveLength(0);
    expect(sim.events.listenerCount()).toBe(goalListeners);
  });
});

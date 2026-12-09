import { describe, expect, it } from 'vitest';
import { collectShards, solveAll, solveGoal, useAt } from '../debug/autoplay';
import { DISRUPTIONS } from '../disruptions';
import { Simulation } from '../sim/simulation';
import { GlobeShaker, MAX_TILT } from '../sim/shaker';
import { generateWorld } from '../world/generate';
import { TUMBLE_TIME } from './general';
import { SHAKE_LOCK, SHAKE_PEAK, SHAKE_THRESHOLDS, SHAKE_WARN } from './shake';

function sim(seed = 5, rules = false): Simulation {
  return new Simulation({
    seed,
    world: generateWorld({ seed }),
    ...(rules ? { rules: DISRUPTIONS } : { activeRules: [] }),
  });
}

/** Runs until the shake settles (or a safety limit). */
function settle(s: Simulation): void {
  for (let i = 0; i < 600 && s.shake.phase !== 'idle'; i++) s.tick({ moveX: 0, moveZ: 0 });
}

describe('GlobeShaker', () => {
  it('tilts after a kick and springs back to rest', () => {
    const g = new GlobeShaker();
    g.kick(1, 0, 1.1);
    let peak = 0;
    for (let i = 0; i < 60; i++) {
      g.update(1 / 60);
      peak = Math.max(peak, Math.abs(g.pitch));
    }
    expect(peak).toBeGreaterThan(MAX_TILT * 0.5);
    expect(peak).toBeLessThan(MAX_TILT * 2.5);
    for (let i = 0; i < 600; i++) g.update(1 / 60);
    expect(g.settled).toBe(true);
  });
});

describe('ShakeDirector', () => {
  it('shakes about three times over a whole globe', () => {
    const s = sim();
    const starts: unknown[] = [];
    s.events.on('shake:start', (e) => starts.push(e));
    for (const goal of ['lights', 'presents', 'bells']) {
      solveGoal(s, goal);
      settle(s);
    }
    expect(SHAKE_THRESHOLDS).toHaveLength(3);
    expect(starts.length).toBeGreaterThanOrEqual(2);
    expect(starts.length).toBeLessThanOrEqual(3);
  });

  it('the first shake comes after the tutorial shard, not in the middle of it', () => {
    const s = sim();
    for (let i = 0; i < 4; i++) useAt(s, `lights/lamp:${i}`);
    s.advance(10);
    expect(s.shake.phase).toBe('idle');
    collectShards(s);
    s.advance(2);
    expect(s.shake.phase).toBe('warn');
  });

  it('locks the controls for a moment from the kick, then lets go', () => {
    const s = sim();
    s.shake.force('elf-tumble');
    s.advance(Math.ceil(SHAKE_WARN * 60) + 2);
    expect(s.shake.locked).toBe(true);
    const x = s.player.x;
    const z = s.player.z;
    s.tick({ moveX: 1, moveZ: 0 });
    // Only the tumble moves the elf, not the stick (no tumble yet before the peak).
    expect(Math.hypot(s.player.x - x, s.player.z - z)).toBeLessThan(0.01);
    s.advance(Math.ceil(SHAKE_LOCK * 60));
    expect(s.shake.locked).toBe(false);
    settle(s);
    expect(s.shake.phase).toBe('idle');
    expect(s.shake.shaker.settled).toBe(true);
  });

  it('knocks the elf over: he slides over a metre and lies stunned for a moment', () => {
    // Seed 1: nothing in the way of the slide.
    const s = sim(1);
    const tumbles: { time: number }[] = [];
    s.events.on('player:tumble', (e) => tumbles.push(e));
    const x = s.player.x;
    const z = s.player.z;
    s.shake.force('elf-tumble');
    s.advance(Math.ceil((SHAKE_WARN + SHAKE_PEAK) * 60) + 1);
    expect(tumbles.map((e) => e.time)).toEqual([TUMBLE_TIME]);
    expect(s.stunned).toBe(true);
    s.advance(30);
    expect(Math.hypot(s.player.x - x, s.player.z - z)).toBeGreaterThan(1);
    // Still lying after the shake's own lock: the stick does nothing.
    expect(s.shake.locked).toBe(false);
    const lx = s.player.x;
    s.tick({ moveX: 1, moveZ: 0 });
    expect(Math.abs(s.player.x - lx)).toBeLessThan(0.01);
    s.advance(Math.ceil(TUMBLE_TIME * 60));
    expect(s.stunned).toBe(false);
    const gx = s.player.x;
    s.tick({ moveX: 1, moveZ: 0 });
    expect(s.player.x - gx).toBeGreaterThan(0.03);
  });

  it('the tumble push is a stat', () => {
    const s = sim();
    s.stats.addModifier({
      id: 'test:calm',
      stat: 'shake.tumbleSpeed',
      phase: 'final',
      op: 'set',
      value: 0,
      source: 'test',
    });
    const x = s.player.x;
    const z = s.player.z;
    s.shake.force('elf-tumble');
    settle(s);
    expect(Math.hypot(s.player.x - x, s.player.z - z)).toBeLessThan(0.01);
  });

  it('drops the carried present at the elf', () => {
    const s = sim(8);
    solveGoal(s, 'lights');
    settle(s);
    const d = s.goals?.runtime('deliver');
    if (!d) throw new Error('no deliver goal');
    useAt(s, 'presents/present:0');
    expect(d.carried()).toBe(0);
    s.shake.force('drop-present');
    settle(s);
    expect(s.shake.lastEvent).toBe('drop-present');
    expect(d.carried()).toBeNull();
    expect(d.state.presents[0]?.state).toBe('ground');
    // It can be picked up again where it fell.
    expect(useAt(s, 'presents/present:0')).toBe(true);
  });

  it('tumbles presents onto other reachable spots; the globe stays winnable', () => {
    const s = sim(12);
    solveGoal(s, 'lights');
    settle(s);
    const d = s.goals?.runtime('deliver');
    const before = d?.state.presents.map((p) => [p.x, p.z]);
    s.shake.force('presents-tumble');
    settle(s);
    expect(d?.state.presents.map((p) => [p.x, p.z])).not.toEqual(before);
    const spots = s.world.sites?.presentSpots ?? [];
    for (const p of d?.state.presents ?? []) {
      expect(spots.some((q) => q.x === p.x && q.z === p.z)).toBe(true);
    }
    solveAll(s);
    expect(s.goals?.complete).toBe(true);
  });

  it('swaps bells and restarts the tune', () => {
    const s = sim(14);
    solveGoal(s, 'lights');
    settle(s);
    const q = s.goals?.runtime('sequence');
    const before = [...(q?.state.sizeAtPost ?? [])];
    s.shake.force('bells-swap');
    settle(s);
    expect(q?.state.sizeAtPost).not.toEqual(before);
    expect([...(q?.state.sizeAtPost ?? [])].sort()).toEqual([0, 1, 2]);
  });

  it('picks no impossible event (nothing to drop, bells asleep)', () => {
    const s = sim(3);
    s.shake.force();
    settle(s);
    expect(s.shake.lastEvent).toBe('elf-tumble');
  });

  it('shows each active curse card once, one per shake', () => {
    const s = sim(6, true);
    const cards: (string | null)[] = [];
    s.events.on('shake:peak', (e) => cards.push(e.curse));
    for (let i = 0; i < 4; i++) {
      s.shake.force();
      settle(s);
    }
    const active = s.rules.activeIds().sort();
    expect(cards.slice(0, active.length)).toEqual(active);
    expect(cards.slice(active.length).every((c) => c === null)).toBe(true);
  });

  it('is deterministic per seed', () => {
    const run = (): string => {
      const s = sim(31);
      const log: string[] = [];
      s.events.on('shake:peak', (e) => log.push(e.event ?? '-'));
      solveAll(s);
      settle(s);
      return `${log.join(',')}|${s.stateHash()}`;
    };
    expect(run()).toBe(run());
  });

  it('never shakes after the globe is complete', () => {
    const s = sim(2);
    solveAll(s);
    settle(s);
    const n = s.shake.count;
    if (s.goals) s.goals.cheer += 1000;
    s.advance(120);
    expect(s.shake.count).toBe(n);
  });
});

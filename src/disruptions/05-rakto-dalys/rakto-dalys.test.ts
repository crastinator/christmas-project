import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { collectShards, solveAll, solveGoal, useAt, waitForShake } from '../../debug/autoplay';
import { canReach, reachable, passableMask } from '../../nav/reach';
import { Simulation } from '../../sim/simulation';
import { bridgesReach } from '../../world/height';
import { layOutGate, UNLOCK_TIME } from './logic';
import rule from '.';

const ID = rule.id;
const KEY = `${ID}/key:`;

function run(globeIndex = 3, seed = 12345): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

const keyCount = (sim: Simulation): number =>
  [...sim.interactions.all()].filter((it) => it.id.startsWith(KEY) && it.enabled()).length;

const GATE = `${ID}/gate`;
const canUnlock = (sim: Simulation): boolean => !!sim.interactions.get(GATE)?.enabled();

/** Turns the key in the gate's lock and waits for the leaves to swing open. */
function unlock(sim: Simulation): void {
  expect(useAt(sim, GATE)).toBe(true);
  sim.advance(Math.ceil(UNLOCK_TIME * 60) + 1);
}

describe('trukdis-05', () => {
  it('opens only when the elf turns all three parts in the lock; parts survive falls and shakes', () => {
    const s = run();
    const { obstacles } = s.world;
    const gate = obstacles.at(-1);
    expect(gate).toBeDefined();
    expect(keyCount(s)).toBe(3);
    expect(canUnlock(s)).toBe(false);
    expect(useAt(s, `${KEY}0`)).toBe(true);
    expect(useAt(s, `${KEY}0`)).toBe(false);
    s.respawn('fell');
    s.respawn('manual');
    s.shake.force('span-collapse');
    waitForShake(s);
    expect(keyCount(s)).toBe(2);
    expect(useAt(s, `${KEY}2`)).toBe(true);
    expect(useAt(s, `${KEY}1`)).toBe(true);
    expect(keyCount(s)).toBe(0);
    // A whole key does nothing from afar: the gate still stands until the elf unlocks it.
    s.advance(300);
    expect(obstacles.at(-1)).toBe(gate);
    expect(canUnlock(s)).toBe(true);
    expect(useAt(s, GATE)).toBe(true);
    expect(canUnlock(s)).toBe(false);
    // The leaves swing open first; only then is the way clear.
    s.advance(Math.floor(UNLOCK_TIME * 60) - 2);
    expect(obstacles.at(-1)).toBe(gate);
    s.advance(4);
    expect(obstacles.at(-1)).not.toBe(gate);
  });

  it('the lock can only be turned standing at the gate', () => {
    const s = run();
    for (let i = 0; i < 3; i++) expect(useAt(s, `${KEY}${i}`)).toBe(true);
    const gate = s.interactions.get(GATE);
    if (!gate) throw new Error('No gate action');
    s.teleport(s.world.spawn.x, s.world.spawn.z);
    expect(Math.hypot(gate.x - s.player.x, gate.z - s.player.z)).toBeGreaterThan(gate.radius);
    const before = s.world.obstacles.length;
    s.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
    s.advance(Math.ceil(UNLOCK_TIME * 60) + 1);
    expect(s.world.obstacles).toHaveLength(before);
    expect(canUnlock(s)).toBe(true);
  });

  it('switching off removes the closed gate and all three actions; reactivation starts fresh', () => {
    const s = run(1, 987);
    expect(keyCount(s)).toBe(3);
    const withGate = s.world.obstacles.length;
    expect(useAt(s, `${KEY}0`)).toBe(true);
    s.rules.deactivate(ID);
    expect(s.world.obstacles).toHaveLength(withGate - 1);
    expect([...s.interactions.all()].filter((it) => it.id.startsWith(`${ID}/`))).toEqual([]);
    expect(s.zones.all('key-part')).toHaveLength(0);
    s.rules.activate(ID);
    expect(s.world.obstacles).toHaveLength(withGate);
    expect(keyCount(s)).toBe(3);
  });

  it('hides the parts on reachable tiles without crossing the gate in all three worlds', () => {
    for (const globeIndex of [1, 2, 3]) {
      for (let seed = 0; seed < 100; seed++) {
        const s = run(globeIndex, seed);
        const w = s.world;
        let reach = w.heights
          ? bridgesReach(w, true)
          : reachable(w.grid, passableMask(w.grid, w.obstacles), w.spawn);
        const shard = w.bridges?.bridgeShard;
        if (shard && !reach[w.grid.worldToIndex(shard.x, shard.z)]) reach = bridgesReach(w, false);
        expect(keyCount(s), `globe ${globeIndex}, seed ${seed}`).toBe(3);
        for (let i = 0; i < 3; i++) {
          const part = s.interactions.get(`${KEY}${i}`);
          if (!part) throw new Error('No key');
          expect(reach[w.grid.worldToIndex(part.x, part.z)]).toBe(1);
        }
        // The elf can also reach the spot in front of the closed gate to unlock it.
        const lock = s.interactions.get(GATE);
        if (!lock) throw new Error('No gate action');
        const stand = w.heights
          ? reach[w.grid.worldToIndex(lock.x, lock.z)] === 1
          : canReach(w.grid, reach, lock, lock.radius / 2);
        expect(stand, `globe ${globeIndex}, seed ${seed}`).toBe(true);
      }
    }
  });

  it('stands across a bridge entrance and stops movement until unlocked', () => {
    const s = new Simulation({ seed: 12345, globeIndex: 3 });
    const w = s.world;
    const layout = layOutGate(w, s.rng.fork(`rule:${ID}`));
    if (!layout) throw new Error('No gate');
    expect(layout.gate.kind).toBe('bridge');
    const bridge = w.bridges?.bridges.find((b) => b.tiles[0] === layout.gate.tile);
    if (!bridge) throw new Error('No guarded bridge');
    const { x, z, dirX, dirZ } = layout.gate;
    const live = run();
    solveGoal(live, 'bridge');
    waitForShake(live);
    live.advance(400);
    const walk = (): number => {
      live.teleport(x - dirX * 0.97, z - dirZ * 0.97);
      live.advance(28, { moveX: dirX, moveZ: dirZ });
      return (live.player.x - x) * dirX + (live.player.z - z) * dirZ;
    };
    expect(walk()).toBeLessThan(0);
    for (let i = 0; i < 3; i++) expect(useAt(live, `${KEY}${i}`)).toBe(true);
    expect(walk()).toBeLessThan(0);
    unlock(live);
    expect(walk()).toBeGreaterThan(0.5);
  });

  it('closes the cave mouth: keys lie out on the mountain, the hall waits for all three', () => {
    for (let seed = 0; seed < 60; seed++) {
      const s = run(4, seed);
      const w = s.world;
      const cave = w.cave;
      if (!cave) throw new Error('No cave');
      const layout = layOutGate(w, createRng(seed));
      expect(layout?.gate.kind, `seed ${seed}`).toBe('mouth');
      expect(keyCount(s), `seed ${seed}`).toBe(3);
      // The lantern is lit (curtain open), the gate still shut.
      const open = bridgesReach(w, true);
      const interior = new Set(cave.interior);
      for (let i = 0; i < 3; i++) {
        const part = s.interactions.get(`${KEY}${i}`);
        if (!part) throw new Error('No key');
        const tile = w.grid.worldToIndex(part.x, part.z);
        expect(open[tile], `seed ${seed}`).toBe(1);
        expect(interior.has(tile)).toBe(false);
      }
      expect(open[w.grid.worldToIndex(cave.table.x, cave.table.z)], `seed ${seed}`).toBe(0);
      // The gate never stands in the way of the lantern it waits for.
      expect(canReach(w.grid, bridgesReach(w, false), cave.lantern, 1.2), `seed ${seed}`).toBe(
        true,
      );
      const lock = s.interactions.get(GATE);
      if (!lock) throw new Error('No gate action');
      expect(open[w.grid.worldToIndex(lock.x, lock.z)], `seed ${seed}`).toBe(1);
    }
  });

  it('a cave run with the gate still ends: parts, lock, then the hall', () => {
    for (let seed = 0; seed < 8; seed++) {
      const s = run(4, seed);
      solveAll(s);
      collectShards(s);
      expect(s.goals?.complete, `seed ${seed}`).toBe(true);
    }
  });

  it('hides some keys beyond the camp when the repair goal can be done without the gate', () => {
    const s = run();
    const w = s.world;
    const before = bridgesReach(w, false);
    const keys = [...s.interactions.all()].filter((it) => it.id.startsWith(KEY));
    expect(keys.some((k) => !before[w.grid.worldToIndex(k.x, k.z)])).toBe(true);
  });

  it('the forest can use a house doorway fallback without chokepoint metadata', () => {
    const w = new Simulation({ seed: 2 }).world;
    const layout = layOutGate({ ...w, chokepoints: [] }, createRng(1));
    expect(layout?.gate.kind).toBe('door');
    expect(layout?.parts).toHaveLength(3);
  });
});

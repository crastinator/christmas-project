import { describe, expect, it } from 'vitest';
import { collectShards, solveAll, solveGoal, useAt } from '../debug/autoplay';
import { Simulation } from '../sim/simulation';
import { createFlatWorld } from '../world/flatWorld';
import { generateWorld } from '../world/generate';
import { GLOBE1_GOALS } from './globe1';
import { SHARD_PICKUP } from './goals';
import { HOUSE_COLOR } from './kinds';

function sim(seed = 4): Simulation {
  return new Simulation({ seed, world: generateWorld({ seed }) });
}

function events(s: Simulation, type: Parameters<Simulation['events']['on']>[0]): unknown[] {
  const out: unknown[] = [];
  s.events.on(type, (e) => out.push(e));
  return out;
}

describe('globe 1 goals', () => {
  it('are three data-driven goals, the lamps first as the tutorial', () => {
    const s = sim();
    expect(GLOBE1_GOALS.map((g) => g.kind)).toEqual(['light', 'deliver', 'sequence']);
    expect(s.goals?.entries.map((e) => e.status)).toEqual(['active', 'locked', 'locked']);
    expect(s.goals?.total()).toBe(3);
  });

  it('the flat test world has no goals', () => {
    expect(new Simulation({ seed: 1, world: createFlatWorld(5) }).goals).toBeNull();
  });

  it('lighting all four lamps releases a shard at the foot of the tree', () => {
    const s = sim();
    const lit = events(s, 'lamp:lit');
    for (let i = 0; i < 3; i++) expect(useAt(s, `lights/lamp:${i}`)).toBe(true);
    expect(s.goals?.get('lights')?.status).toBe('active');
    // A lit lamp cannot be lit again.
    expect(useAt(s, 'lights/lamp:0')).toBe(false);
    useAt(s, 'lights/lamp:3');
    expect(lit).toHaveLength(4);
    expect(s.goals?.get('lights')?.status).toBe('solved');
    const shard = s.goals?.shards[0];
    expect(shard).toMatchObject({ goal: 'lights', x: s.world.spawn.x, z: s.world.spawn.z });
    // It flies for a moment before it can be picked up.
    s.teleport(shard?.x ?? 0, shard?.z ?? 0);
    s.tick({ moveX: 0, moveZ: 0 });
    expect(s.goals?.collected()).toBe(0);
    collectShards(s);
    expect(s.goals?.collected()).toBe(1);
    expect(s.goals?.entries.map((e) => e.status)).toEqual(['done', 'active', 'active']);
  });

  it('a shard is only picked up in reach', () => {
    const s = sim();
    solveGoal(s, 'lights');
    const s2 = sim();
    for (let i = 0; i < 4; i++) useAt(s2, `lights/lamp:${i}`);
    const shard = s2.goals?.shards[0];
    s2.teleport((shard?.x ?? 0) + SHARD_PICKUP + 0.3, shard?.z ?? 0);
    s2.advance(120);
    expect(s2.goals?.collected()).toBe(0);
    expect(s.goals?.collected()).toBe(1);
  });

  it('each house wants the present of its roof colour: red, blue, green', () => {
    for (const seed of [1, 9, 42]) {
      const s = sim(seed);
      const d = s.goals?.runtime('deliver');
      if (!d) throw new Error('no deliver goal');
      s.world.houses.forEach((h, k) => {
        expect(d.state.houseColors[k]).toBe(HOUSE_COLOR[h.variant]);
      });
      expect([...d.state.houseColors].sort()).toEqual(['blue', 'green', 'red']);
      expect(d.state.presents.map((p) => p.color).sort()).toEqual(['blue', 'green', 'red']);
    }
  });

  it('a present goes only to the house with its bow colour', () => {
    const s = sim(9);
    solveGoal(s, 'lights');
    const d = s.goals?.runtime('deliver');
    if (!d) throw new Error('no deliver goal');
    const rejected = events(s, 'present:rejected');
    const red = d.state.presents.findIndex((p) => p.color === 'red');
    const wrong = d.state.houseColors.findIndex((c) => c !== 'red');
    const right = d.state.houseColors.indexOf('red');
    expect(useAt(s, `presents/present:${red}`)).toBe(true);
    expect(d.carried()).toBe(red);
    // Only one at a time.
    const other = (red + 1) % 3;
    expect(useAt(s, `presents/present:${other}`)).toBe(false);
    useAt(s, `presents/house:${wrong}`);
    expect(rejected).toHaveLength(1);
    expect(d.carried()).toBe(red);
    useAt(s, `presents/house:${right}`);
    expect(d.carried()).toBeNull();
    expect(d.state.presents[red]?.state).toBe('delivered');
    expect(d.progress()).toEqual({ n: 1, total: 3 });
  });

  it('the bells must ring in the carved order; a wrong bell starts over', () => {
    const s = sim(21);
    solveGoal(s, 'lights');
    const q = s.goals?.runtime('sequence');
    if (!q) throw new Error('no bell goal');
    const st = q.state;
    // The carved order is never simply small to large.
    expect(st.order).not.toEqual([0, 1, 2]);
    expect([...st.order].sort()).toEqual([0, 1, 2]);
    const postFor = (size: number): number => st.sizeAtPost.indexOf(size);
    useAt(s, `bells/bell:${postFor(st.order[0] ?? 0)}`);
    expect(st.step).toBe(1);
    useAt(s, `bells/bell:${postFor(st.order[2] ?? 0)}`);
    expect(st.step).toBe(0);
    for (const size of st.order) useAt(s, `bells/bell:${postFor(size)}`);
    expect(st.awake).toBe(true);
    expect(s.goals?.get('bells')?.status).toBe('solved');
  });

  it('a bell swap keeps the puzzle solvable', () => {
    const s = sim(21);
    solveGoal(s, 'lights');
    const q = s.goals?.runtime('sequence');
    if (!q) throw new Error('no bell goal');
    useAt(s, `bells/bell:${q.state.sizeAtPost.indexOf(q.state.order[0] ?? 0)}`);
    q.swap(0, 2);
    expect(q.state.step).toBe(0);
    solveGoal(s, 'bells');
    expect(s.goals?.get('bells')?.status).toBe('done');
  });

  it('the whole globe can be finished on 100 seeds, and only once', () => {
    for (let seed = 0; seed < 100; seed++) {
      const s = sim(seed);
      const done = events(s, 'globe:complete');
      solveAll(s);
      expect(s.goals?.complete, `seed ${seed}`).toBe(true);
      expect(s.goals?.collected()).toBe(3);
      s.advance(10);
      expect(done).toHaveLength(1);
    }
  }, 30_000);

  it('cheer adds up for the Grinch meter', () => {
    const s = sim(3);
    solveAll(s);
    // Lamps 4×6+6, presents 3×8+6, bells 3×5+6, shards 3×12.
    expect(s.goals?.cheer).toBe(30 + 30 + 21 + 36);
  });

  it('goal play is deterministic per seed', () => {
    const a = sim(77);
    const b = sim(77);
    solveAll(a);
    solveAll(b);
    expect(a.stateHash()).toBe(b.stateHash());
    expect(a.goals?.runtime('deliver')?.state.houseColors).toEqual(
      b.goals?.runtime('deliver')?.state.houseColors,
    );
    expect(a.goals?.runtime('sequence')?.state.order).toEqual(
      b.goals?.runtime('sequence')?.state.order,
    );
  });
});

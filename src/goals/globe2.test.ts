import { describe, expect, it } from 'vitest';
import { breakBlock, collectShards, solveAll, solveGoal, waitForShake } from '../debug/autoplay';
import { GENERAL_EVENTS } from '../events/general';
import { createRng } from '../core/rng';
import { Simulation } from '../sim/simulation';
import { generateLakes } from '../world/lakes';
import { GLOBE2_GOALS } from './globe2';
import { BREAK_SPEED, GUST_DISTANCE, LETTER_CATCH, STAR_ORDER } from './lakeKinds';

const IDLE = { moveX: 0, moveZ: 0 };

function sim(seed = 4): Simulation {
  return new Simulation({ seed, globeIndex: 2, rules: [] });
}

function events(s: Simulation, type: Parameters<Simulation['events']['on']>[0]): unknown[] {
  const out: unknown[] = [];
  s.events.on(type, (e) => out.push(e));
  return out;
}

function blocksOf(s: Simulation) {
  const b = s.goals?.runtime('break');
  if (!b) throw new Error('no blocks');
  return b.state.blocks;
}

/** Slides from `run` metres away straight into block `i`, holding the stick at `power`. */
function hit(s: Simulation, i: number, run: number, power = 1): void {
  const b = blocksOf(s)[i];
  if (!b) throw new Error('no block');
  const world = s.world;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const x = b.x + Math.cos(a) * run;
    const z = b.z + Math.sin(a) * run;
    const tile = world.grid.worldToIndex(x, z);
    if (tile < 0 || world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.4)) {
      continue;
    }
    s.teleport(x, z);
    const before = b.cracks + (b.broken ? 10 : 0);
    for (let t = 0; t < 120; t++) {
      const dx = b.x - s.player.x;
      const dz = b.z - s.player.z;
      const d = Math.hypot(dx, dz) || 1;
      s.tick({ moveX: (dx / d) * power, moveZ: (dz / d) * power });
      if (b.cracks + (b.broken ? 10 : 0) !== before) {
        // The goal reacts to the bump while events are delivered: its own events come next tick.
        s.tick(IDLE);
        return;
      }
    }
  }
}

describe('globe 2 goals', () => {
  it('are the frozen presents first, then the star and the letter', () => {
    const s = sim();
    expect(s.world.theme).toBe('lakes');
    expect(GLOBE2_GOALS.map((g) => g.kind)).toEqual(['break', 'pattern', 'letter']);
    expect(s.goals?.entries.map((e) => e.status)).toEqual(['active', 'locked', 'locked']);
  });

  it('the lakes world is used for globe 2 only', () => {
    expect(new Simulation({ seed: 3, globeIndex: 1 }).world.theme).toBe('forest');
    expect(new Simulation({ seed: 3, globeIndex: 2 }).world.theme).toBe('lakes');
  });

  it('a slow hit only cracks a block, a fast slide breaks it', () => {
    const s = sim();
    const cracked = events(s, 'block:cracked');
    const broken = events(s, 'block:broken');
    // From close up with the stick barely pushed the elf cannot reach the breaking speed.
    hit(s, 0, 1.3, 0.3);
    expect(cracked).toHaveLength(1);
    expect(blocksOf(s)[0]?.cracks).toBe(1);
    expect(blocksOf(s)[0]?.broken).toBe(false);
    expect(breakBlock(s, 0)).toBe(true);
    expect(broken).toHaveLength(1);
    expect(broken[0]).toMatchObject({ index: 0, n: 1, total: 3 });
    // A broken block is no longer in the way.
    const [b] = blocksOf(s);
    const at = { x: b?.x, z: b?.z };
    expect(s.world.obstacles.some((o) => o.x === at.x && o.z === at.z)).toBe(false);
  });

  it('breaks at 70 % of the walking speed', () => {
    expect(BREAK_SPEED).toBeCloseTo(0.7 * 4, 9);
  });

  it('a natural shake can move the last unbroken block before the shard is released', () => {
    const s = sim(0);
    const moved = events(s, 'block:moved');
    expect(breakBlock(s, 0)).toBe(true);
    expect(s.shake.count).toBe(0);
    expect(breakBlock(s, 1)).toBe(true);
    waitForShake(s);
    expect(moved).toEqual([expect.objectContaining({ index: 2 })]);
    expect(s.goals?.get('blocks')?.status).toBe('active');
    expect(breakBlock(s, 2)).toBe(true);
  });

  it('three broken blocks release the shard at the last one', () => {
    const s = sim();
    for (let i = 0; i < 3; i++) expect(breakBlock(s, i)).toBe(true);
    expect(s.goals?.get('blocks')?.status).toBe('solved');
    const last = blocksOf(s)[2];
    expect(s.goals?.shards[0]).toMatchObject({ goal: 'blocks', x: last?.x, z: last?.z });
    collectShards(s);
    expect(s.goals?.entries.map((e) => e.status)).toEqual(['done', 'active', 'active']);
  });

  it('the star is drawn point by point and closes on the first one', () => {
    const s = sim();
    solveGoal(s, 'blocks');
    const p = s.goals?.runtime('pattern');
    if (!p) throw new Error('no pattern');
    const points = events(s, 'star:point');
    // The wrong point does nothing: only the glowing next one counts.
    const wrong = p.state.points[STAR_ORDER[2] ?? 0];
    s.teleport(wrong?.x ?? 0, wrong?.z ?? 0);
    s.tick(IDLE);
    expect(points).toHaveLength(0);
    solveGoal(s, 'star');
    // A shake on the way may melt a line, which is drawn again: at least one touch per point.
    expect(points.length).toBeGreaterThanOrEqual(STAR_ORDER.length);
    expect(points.at(-1)).toMatchObject({ touched: STAR_ORDER.length, lines: 5, total: 5 });
    expect(s.goals?.get('star')?.status).toBe('done');
  });

  function halfwayThroughStar(s: Simulation) {
    solveGoal(s, 'blocks');
    const pattern = s.goals?.runtime('pattern');
    if (!pattern) throw new Error('no pattern');
    const { state } = pattern;
    for (const index of state.order.slice(0, 3)) {
      const point = state.points[index];
      if (!point) throw new Error('missing star point');
      s.teleport(point.x + 1.2, point.z);
      s.tick(IDLE);
      s.teleport(point.x, point.z);
      s.tick(IDLE);
    }
    expect(state.touched).toBe(3);
    return state;
  }

  it('a melted line stays gone until the elf leaves its point and returns', () => {
    const s = sim();
    const state = halfwayThroughStar(s);
    const { x, z } = s.player;
    s.tick(IDLE);
    s.shake.force('star-melt');
    waitForShake(s);
    expect(state.touched).toBe(2);

    s.teleport(x + 1.2, z);
    s.tick(IDLE);
    s.teleport(x, z);
    s.tick(IDLE);
    expect(state.touched).toBe(3);
  });

  it('autoplay finishes the star even if the shake melts a line while it waits', () => {
    const s = sim();
    const state = halfwayThroughStar(s);
    s.respawn('manual');
    s.shake.force('star-melt');
    solveGoal(s, 'star');
    expect(s.shake.lastEvent).toBe('star-melt');
    expect(state.touched).toBe(state.order.length);
    expect(s.goals?.get('star')?.status).toBe('done');
  });

  it('the wind carries the letter 3–5 m every few seconds', () => {
    const s = sim(9);
    solveGoal(s, 'blocks');
    const l = s.goals?.runtime('letter');
    if (!l) throw new Error('no letter');
    const blown = events(s, 'letter:blown');
    const start = { x: l.state.x, z: l.state.z };
    s.teleport(s.world.spawn.x, s.world.spawn.z);
    s.advance(60 * 7);
    expect(blown.length).toBeGreaterThanOrEqual(1);
    const to = blown[0] as { x: number; z: number };
    const d = Math.hypot(to.x - start.x, to.z - start.z);
    expect(d).toBeGreaterThanOrEqual(GUST_DISTANCE.min - 1e-9);
    expect(d).toBeLessThanOrEqual(GUST_DISTANCE.max + 1e-9);
  });

  it('running onto the letter catches it and releases the shard', () => {
    const s = sim();
    solveGoal(s, 'blocks');
    const l = s.goals?.runtime('letter');
    if (!l) throw new Error('no letter');
    const caught = events(s, 'letter:caught');
    s.teleport(l.state.x + LETTER_CATCH * 0.5, l.state.z);
    s.tick(IDLE);
    expect(caught).toHaveLength(1);
    expect(s.goals?.get('letter')?.status).toBe('solved');
  });

  it('a shake slides the unbroken blocks and blows the letter away', () => {
    const s = sim();
    const before = blocksOf(s).map((b) => ({ x: b.x, z: b.z }));
    const slide = GENERAL_EVENTS.find((e) => e.id === 'blocks-slide');
    expect(slide?.weight(s)).toBeGreaterThan(0);
    slide?.apply(s, createRng(2), { x: 1, z: 0 });
    const moved = blocksOf(s).filter((b, i) => {
      const was = before[i];
      return !was || b.x !== was.x || b.z !== was.z;
    });
    expect(moved.length).toBeGreaterThan(0);
    // The world's obstacles moved with the blocks.
    for (const b of blocksOf(s)) {
      expect(s.world.obstacles.some((o) => o.x === b.x && o.z === b.z)).toBe(true);
    }
    // ...and they can still be broken.
    for (let i = 0; i < 3; i++) expect(breakBlock(s, i)).toBe(true);
    collectShards(s);
    const l = s.goals?.runtime('letter');
    const from = { x: l?.state.x ?? 0, z: l?.state.z ?? 0 };
    s.teleport(s.world.spawn.x, s.world.spawn.z);
    GENERAL_EVENTS.find((e) => e.id === 'letter-away')?.apply(s, createRng(3), { x: 1, z: 0 });
    s.advance(120);
    expect(Math.hypot((l?.state.x ?? 0) - from.x, (l?.state.z ?? 0) - from.z)).toBeGreaterThan(1);
  });

  it('the whole globe can be played through on many seeds', () => {
    for (let seed = 0; seed < 40; seed++) {
      const s = new Simulation({ seed, globeIndex: 2, rules: [], world: generateLakes({ seed }) });
      solveAll(s);
      expect(s.goals?.complete, `seed ${seed}`).toBe(true);
    }
  }, 60_000);
});

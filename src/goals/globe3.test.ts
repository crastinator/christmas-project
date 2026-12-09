import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { collectShards, solveAll, solveGoal, useAt, waitForShake } from '../debug/autoplay';
import { GENERAL_EVENTS } from '../events/general';
import { FALL_TIME, Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';
import { heightStep } from '../world/bridges';
import { heightAt } from '../world/height';
import type { BridgeSites } from '../world/types';
import { TAKE_LETTER } from './bridgeKinds';
import { SHARD_PICKUP } from './goals';

const IDLE = { moveX: 0, moveZ: 0 };
const FALL_TICKS = Math.round(FALL_TIME * 60);

function sim(seed = 4): Simulation {
  return new Simulation({ seed, globeIndex: 3, rules: [] });
}

function sitesOf(s: Simulation): BridgeSites {
  if (!s.world.bridges) throw new Error('no bridges');
  return s.world.bridges;
}

function repairOf(s: Simulation) {
  const r = s.goals?.runtime('repair');
  if (!r) throw new Error('no repair goal');
  return r;
}

function events(s: Simulation, type: Parameters<Simulation['events']['on']>[0]): unknown[] {
  const out: unknown[] = [];
  s.events.on(type, (e) => out.push(e));
  return out;
}

/** Carries plank `k` to the bridge's end and lays it. */
function lay(s: Simulation, k: number): void {
  expect(useAt(s, `bridge/plank:${k}`)).toBe(true);
  expect(useAt(s, 'bridge/gap')).toBe(true);
}

/** Shortest tile path over open edges (cliffs, rails and the abyss respected). */
function tilePath(s: Simulation, from: number, to: number): number[] {
  const { grid } = s.world;
  const step = heightStep(s.world);
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  while (queue.length > 0) {
    const i = queue.shift() as number;
    if (i === to) break;
    const p = grid.pos(i);
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
      const j = grid.idx(p.x + dx, p.z + dz);
      if (prev.has(j) || !grid.has(j, TileFlag.Walkable) || !step(i, dx, dz)) continue;
      prev.set(j, i);
      queue.push(j);
    }
  }
  const out: number[] = [];
  for (let i = to; i >= 0 && prev.has(i); i = prev.get(i) ?? -1) out.unshift(i);
  return out;
}

/** Walks the elf straight towards a point for up to `ticks` ticks (no teleport). */
function walkTo(s: Simulation, x: number, z: number, ticks = 400): void {
  for (let t = 0; t < ticks && !s.fall; t++) {
    const dx = x - s.player.x;
    const dz = z - s.player.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    s.tick({ moveX: dx / Math.max(d, 0.2), moveZ: dz / Math.max(d, 0.2) });
  }
}

describe('globe 3 goals', () => {
  it('are the broken bridge first, then the beacons and the letter', () => {
    const s = sim();
    expect(s.world.theme).toBe('bridges');
    expect(s.goals?.entries.map((e) => [e.def.id, e.status])).toEqual([
      ['bridge', 'active'],
      ['beacons', 'locked'],
      ['letter', 'locked'],
    ]);
    solveGoal(s, 'bridge');
    expect(s.goals?.entries.map((e) => e.status)).toEqual(['done', 'active', 'active']);
  });

  it('each plank fills the next gap: the mended bridge can be walked to pillar 1', () => {
    const s = sim(7);
    const sites = sitesOf(s);
    const laid = events(s, 'plank:laid');
    const r = repairOf(s);
    // One plank at a time.
    expect(useAt(s, 'bridge/plank:0')).toBe(true);
    expect(s.goals?.carrying()).toBe(true);
    expect(s.interactions.get('bridge/plank:1')?.enabled()).toBe(false);
    expect(useAt(s, 'bridge/gap')).toBe(true);
    expect(s.goals?.carrying()).toBe(false);
    s.tick(IDLE);
    const [first, second, third] = sites.gaps as [number, number, number];
    expect(s.world.grid.has(first, TileFlag.Walkable)).toBe(true);
    expect(s.world.grid.has(first, TileFlag.Chasm)).toBe(false);
    expect(s.world.grid.has(second, TileFlag.Chasm)).toBe(true);
    expect(laid).toEqual([{ index: 0, gap: first, n: 1, total: 3 }]);
    // The rest (a shake after the second plank may slide one back: it is laid again).
    solveGoal(s, 'bridge');
    expect(r.state.laid).toBe(3);
    expect(s.world.grid.has(third, TileFlag.Walkable)).toBe(true);
    expect(s.goals?.shards[0]).toMatchObject(sites.bridgeShard);
    expect(s.goals?.collected()).toBe(1);
    // Really walk from the camp over the mended bridge to pillar 1.
    waitForShake(s);
    s.teleport(s.world.spawn.x, s.world.spawn.z);
    const { grid } = s.world;
    const path = tilePath(
      s,
      grid.worldToIndex(s.world.spawn.x, s.world.spawn.z),
      grid.worldToIndex(sites.bridgeShard.x, sites.bridgeShard.z),
    );
    expect(path.length).toBeGreaterThan(4);
    for (const i of sites.gaps) expect(path).toContain(i);
    for (const i of path) {
      const p = s.world.grid.pos(i);
      const c = s.world.grid.tileCenter(p.x, p.z);
      walkTo(s, c.x, c.z);
    }
    walkTo(s, sites.bridgeShard.x, sites.bridgeShard.z);
    expect(s.fall).toBeNull();
    expect(
      Math.hypot(s.player.x - sites.bridgeShard.x, s.player.z - sites.bridgeShard.z),
    ).toBeLessThan(0.1);
    expect(s.player.y).toBe(heightAt(s.world, sites.bridgeShard.x, sites.bridgeShard.z));
  });

  it('a plank carried into the abyss is back on the camp; progress is kept', () => {
    const s = sim(9);
    const sites = sitesOf(s);
    lay(s, 0);
    const lost = events(s, 'plank:lost');
    expect(useAt(s, 'bridge/plank:1')).toBe(true);
    // Off the end of the bridge, into the next gap.
    const end = repairOf(s).laySpot();
    s.teleport(end.x, end.z);
    const b = sites.bridges[0];
    if (!b) throw new Error('no bridge');
    for (let t = 0; t < 60 && !s.fall; t++) s.tick({ moveX: b.dirX, moveZ: b.dirZ });
    expect(s.fall).not.toBeNull();
    s.advance(FALL_TICKS + 1, IDLE);
    expect(lost).toEqual([{ index: 1 }]);
    const p = repairOf(s).state.planks[1];
    expect(p).toMatchObject({ state: 'ground', x: p?.home.x, z: p?.home.z });
    expect(repairOf(s).state.laid).toBe(1);
    expect(s.goals?.carrying()).toBe(false);
  });

  it('a shard a terrace above cannot be picked up from below, only on its own terrace', () => {
    const s = sim();
    const { grid } = s.world;
    let pair: { low: number; high: number } | null = null;
    for (let i = 0; i < grid.flags.length && !pair; i++) {
      if (!grid.has(i, TileFlag.Walkable)) continue;
      const p = grid.pos(i);
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const j = grid.idx(p.x + dx, p.z + dz);
        if (!grid.inGlobe(p.x + dx, p.z + dz) || !grid.has(j, TileFlag.Walkable)) continue;
        const a = grid.tileCenter(p.x, p.z);
        const q = grid.pos(j);
        const b = grid.tileCenter(q.x, q.z);
        const dy = heightAt(s.world, b.x, b.z) - heightAt(s.world, a.x, a.z);
        if (Math.abs(dy) >= 0.9) pair = dy > 0 ? { low: i, high: j } : { low: j, high: i };
      }
    }
    if (!pair) throw new Error('no terrace step');
    const lp = grid.pos(pair.low);
    const hp = grid.pos(pair.high);
    const low = grid.tileCenter(lp.x, lp.z);
    const high = grid.tileCenter(hp.x, hp.z);
    s.goals?.shards.push({
      goal: 'bridge',
      x: high.x,
      z: high.z,
      fromX: high.x,
      fromY: 5,
      fromZ: high.z,
      state: 'waiting',
      readyAt: 0,
    });
    // At the foot of the step, well within the horizontal pickup distance.
    const near = { x: low.x + (high.x - low.x) * 0.3, z: low.z + (high.z - low.z) * 0.3 };
    expect(Math.hypot(high.x - near.x, high.z - near.z)).toBeLessThan(SHARD_PICKUP);
    s.teleport(near.x, near.z);
    s.goals?.update();
    expect(s.goals?.collected()).toBe(0);
    s.teleport(high.x, high.z);
    s.goals?.update();
    expect(s.goals?.collected()).toBe(1);
  });

  it('three lit beacons cross their beams over one pillar and drop the shard there', () => {
    const s = sim(11);
    const sites = sitesOf(s);
    solveGoal(s, 'bridge');
    const lit = events(s, 'beacon:lit');
    sites.beacons.forEach((_, i) => {
      expect(useAt(s, `beacons/beacon:${i}`)).toBe(true);
    });
    s.tick(IDLE);
    expect(lit).toHaveLength(3);
    expect(s.goals?.get('beacons')?.status).toBe('solved');
    const shard = s.goals?.shards.find((x) => x.goal === 'beacons');
    expect(shard).toMatchObject(sites.beamShard);
    expect(shard?.fromY).toBeGreaterThan(heightAt(s.world, sites.beamShard.x, sites.beamShard.z));
  });

  it('walking onto the letter on the far pillar takes it and frees the last shard', () => {
    const s = sim(13);
    const sites = sitesOf(s);
    solveGoal(s, 'bridge');
    const taken = events(s, 'letter:taken');
    s.teleport(sites.letter.x + TAKE_LETTER + 0.3, sites.letter.z);
    s.tick(IDLE);
    expect(taken).toHaveLength(0);
    s.teleport(sites.letter.x, sites.letter.z);
    s.tick(IDLE);
    s.tick(IDLE);
    expect(taken).toEqual([{ x: sites.letter.x, z: sites.letter.z }]);
    expect(s.goals?.get('letter')?.status).toBe('solved');
  });

  it('debug autoplay can start after picking up a plank', () => {
    const s = sim(19);
    expect(useAt(s, 'bridge/plank:0')).toBe(true);
    solveAll(s);
    expect(s.goals?.complete).toBe(true);
  });

  it('debug autoplay finishes globe 3 for many seeds', () => {
    for (let seed = 0; seed < 25; seed++) {
      const s = sim(seed);
      solveAll(s);
      expect(s.goals?.complete, `seed ${seed}`).toBe(true);
    }
  }, 30_000);
});

describe('globe 3 shakes', () => {
  it('a placed plank slides off the unfinished bridge, never from under the elf', () => {
    const s = sim(5);
    const sites = sitesOf(s);
    lay(s, 0);
    lay(s, 1);
    waitForShake(s);
    // That shake may have slid one already: lay it again.
    const r = repairOf(s);
    if (r.state.laid < 2)
      lay(
        s,
        r.state.planks.findIndex((p) => p.state === 'ground'),
      );
    expect(r.state.laid).toBe(2);
    const ev = GENERAL_EVENTS.find((e) => e.id === 'plank-slide');
    if (!ev) throw new Error('no plank-slide');
    // Standing on the last plank: not now.
    const last = s.world.grid.pos(sites.gaps[1] ?? 0);
    const on = s.world.grid.tileCenter(last.x, last.z);
    s.teleport(on.x, on.z);
    expect(ev.weight(s)).toBe(0);
    s.teleport(s.world.spawn.x, s.world.spawn.z);
    expect(ev.weight(s)).toBeGreaterThan(0);
    const slid = r.state.planks.findIndex((p) => p.gap === 1);
    s.shake.force('plank-slide');
    waitForShake(s);
    expect(r.state.laid).toBe(1);
    expect(s.world.grid.has(sites.gaps[1] ?? 0, TileFlag.Chasm)).toBe(true);
    expect(r.state.planks[slid]).toMatchObject({ state: 'ground', gap: -1 });
    // It can be laid again: nothing is lost.
    solveGoal(s, 'bridge');
    expect(s.goals?.get('bridge')?.status).toBe('done');
  });

  it('a bridge the elf has not crossed collapses for 6 s, then freezes back', () => {
    const s = sim(6);
    const sites = sitesOf(s);
    solveGoal(s, 'bridge');
    waitForShake(s);
    // Anything an earlier shake broke has frozen back.
    s.advance(6 * 60 + 2, IDLE);
    const crossed = sites.bridges[1];
    if (!crossed) throw new Error('no bridge');
    for (const i of crossed.tiles) s.visited.add(i);
    s.shake.force('span-collapse');
    s.advance(Math.round(0.8 * 60) + Math.round(0.5 * 60) + 1, IDLE);
    expect(s.shake.lastEvent).toBe('span-collapse');
    const down = sites.bridges.filter((b) => b.tiles.some((i) => s.isHole(i)));
    expect(down).toHaveLength(1);
    expect(down[0]).not.toBe(crossed);
    expect(down[0]).not.toBe(sites.bridges[0]);
    s.advance(6 * 60 + 2, IDLE);
    expect(sites.bridges.some((b) => b.tiles.some((i) => s.isHole(i)))).toBe(false);
  });

  it('a gust carries the letter to another far pillar', () => {
    const s = sim(8);
    const sites = sitesOf(s);
    solveGoal(s, 'bridge');
    waitForShake(s);
    const l = s.goals?.runtime('farLetter');
    if (!l) throw new Error('no letter');
    s.teleport(s.world.spawn.x, s.world.spawn.z);
    s.shake.force('far-letter-away');
    waitForShake(s);
    s.advance(120, IDLE);
    expect(l.state.flight).toBeNull();
    const spot = sites.letterSpots.find((p) => p.x === l.state.x && p.z === l.state.z);
    expect(spot).toBeDefined();
    expect(l.state.x !== sites.letter.x || l.state.z !== sites.letter.z).toBe(true);
  });

  it('a tumble never throws the elf into the abyss, whatever the direction', () => {
    const tumble = GENERAL_EVENTS.find((e) => e.id === 'elf-tumble');
    if (!tumble) throw new Error('no elf-tumble');
    for (let seed = 0; seed < 12; seed++) {
      const s = sim(seed);
      const { grid } = s.world;
      // Every walkable tile at the edge of the abyss, a tumble straight out over it.
      // (Not fragile ice: standing there through all four tumbles would break it, as it should.)
      const edges = grid.indices((i) => {
        if (!grid.has(i, TileFlag.Walkable) || grid.has(i, TileFlag.Fragile)) return false;
        const p = grid.pos(i);
        return [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dz]) => grid.has(grid.idx(p.x + (dx ?? 0), p.z + (dz ?? 0)), TileFlag.Chasm));
      });
      for (const i of edges.slice(0, 30)) {
        const p = grid.pos(i);
        const c = grid.tileCenter(p.x, p.z);
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          s.teleport(c.x, c.z);
          const falls = events(s, 'player:fall');
          tumble.apply(s, createRng(1), { x: dx, z: dz });
          s.advance(90, IDLE);
          expect(falls, `seed ${seed} tile ${i}`).toEqual([]);
          expect(s.fall, `seed ${seed} tile ${i}`).toBeNull();
          expect(grid.has(grid.worldToIndex(s.player.x, s.player.z), TileFlag.Walkable)).toBe(true);
        }
      }
    }
  });

  it('shakes in a full run only pick events that can happen, and the globe still ends', () => {
    for (let seed = 0; seed < 10; seed++) {
      const s = sim(seed);
      const seen: (string | null)[] = [];
      s.events.on('shake:peak', (e) => seen.push(e.event));
      solveAll(s);
      collectShards(s);
      expect(s.goals?.complete, `seed ${seed}`).toBe(true);
      expect(seen.length).toBeGreaterThan(0);
      for (const id of seen) {
        expect(['plank-slide', 'span-collapse', 'far-letter-away', 'elf-tumble']).toContain(id);
      }
    }
  });
});

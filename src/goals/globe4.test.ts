import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { collectShards, solveAll, solveGoal, useAt, waitForShake } from '../debug/autoplay';
import { GENERAL_EVENTS, SLAB_TIME, slabsOf } from '../events/general';
import { FALL_TIME, Simulation } from '../sim/simulation';
import { caveReach } from '../world/cave';
import { TileFlag } from '../world/grid';
import { heightAt, heightStep } from '../world/height';
import type { CaveSites } from '../world/types';
import { KUCIOS_ITEMS, TORCH_REACH } from './caveKinds';

const IDLE = { moveX: 0, moveZ: 0 };
const FALL_TICKS = Math.round(FALL_TIME * 60);
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function sim(seed = 4): Simulation {
  return new Simulation({ seed, globeIndex: 4, rules: [] });
}

function sitesOf(s: Simulation): CaveSites {
  if (!s.world.cave) throw new Error('no cave');
  return s.world.cave;
}

function events(s: Simulation, type: Parameters<Simulation['events']['on']>[0]): unknown[] {
  const out: unknown[] = [];
  s.events.on(type, (e) => out.push(e));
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

/** Shortest tile path over open edges, never over fragile ice. */
function tilePath(s: Simulation, from: number, to: number): number[] {
  const { grid } = s.world;
  const step = heightStep(s.world);
  const free = new Set(caveReachTiles(s));
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  while (queue.length > 0) {
    const i = queue.shift() as number;
    if (i === to) break;
    const p = grid.pos(i);
    for (const [dx, dz] of DIRS) {
      if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
      const j = grid.idx(p.x + dx, p.z + dz);
      if (prev.has(j) || !free.has(j) || !step(i, dx, dz)) continue;
      prev.set(j, i);
      queue.push(j);
    }
  }
  const out: number[] = [];
  for (let i = to; i >= 0 && prev.has(i); i = prev.get(i) ?? -1) out.unshift(i);
  return out;
}

function caveReachTiles(s: Simulation): number[] {
  const open = caveReach(s.world, s.goals?.get('lantern')?.status !== 'active');
  return s.world.grid.indices((i) => open[i] === 1).slice();
}

function walkPath(s: Simulation, to: { x: number; z: number }): void {
  const { grid } = s.world;
  const path = tilePath(
    s,
    grid.worldToIndex(s.player.x, s.player.z),
    grid.worldToIndex(to.x, to.z),
  );
  expect(path.length).toBeGreaterThan(1);
  for (const i of path) {
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    walkTo(s, c.x, c.z);
  }
}

describe('globe 4 goals', () => {
  it('are the lantern first, then the Kūčių table and the crooked spruce', () => {
    const s = sim();
    expect(s.world.theme).toBe('cave');
    expect(s.goals?.entries.map((e) => [e.def.id, e.status])).toEqual([
      ['lantern', 'active'],
      ['table', 'locked'],
      ['spruce', 'locked'],
    ]);
    solveGoal(s, 'lantern');
    expect(s.goals?.entries.map((e) => e.status)).toEqual(['done', 'active', 'active']);
  });

  it('the ember carried up the ledge lights the lantern: the curtain melts, the cave opens', () => {
    const s = sim(7);
    const sites = sitesOf(s);
    const lit = events(s, 'lantern:lit');
    const torches = events(s, 'torch:lit');
    expect(useAt(s, 'lantern/lantern')).toBe(false);
    expect(useAt(s, 'lantern/ember')).toBe(true);
    expect(s.goals?.carrying()).toBe(true);
    expect(s.goals?.runtime('ember')?.state.ember).toBe('carried');
    // Really walk it up: from the campfire, ramp by ramp, twice round the mountain to the lantern.
    walkPath(s, sites.mouth);
    expect(s.fall).toBeNull();
    expect(s.player.y).toBe(8);
    expect(sites.floor).toBe(8);
    // Every torch on the way caught the carried ember.
    expect(torches.map((e) => (e as { index: number }).index)).toEqual([0, 1, 2]);
    expect(s.goals?.runtime('ember')?.state.ember).toBe('carried');
    for (const i of sites.curtain) expect(s.world.grid.has(i, TileFlag.Walkable)).toBe(false);
    s.tick({ ...IDLE, pressed: new Set(['interact']) });
    s.tick(IDLE);
    expect(lit).toHaveLength(1);
    for (const i of sites.curtain) expect(s.world.grid.has(i, TileFlag.Walkable)).toBe(true);
    expect(s.goals?.carrying()).toBe(false);
    expect(s.goals?.shards[0]).toMatchObject(sites.shards.lantern);
    collectShards(s);
    expect(s.goals?.get('lantern')?.status).toBe('done');
    // And into the cave, past where the curtain hung, to the table.
    walkPath(s, sites.shards.table);
    expect(s.fall).toBeNull();
    expect(
      Math.hypot(s.player.x - sites.shards.table.x, s.player.z - sites.shards.table.z),
    ).toBeLessThan(0.06);
  });

  it('the ember goes out in the abyss and glows again at the campfire', () => {
    const s = sim(9);
    const { grid } = s.world;
    const lost = events(s, 'ember:lost');
    expect(useAt(s, 'lantern/ember')).toBe(true);
    // Off any ledge into the abyss.
    const edge = grid.indices((i) => {
      if (!grid.has(i, TileFlag.Walkable) || grid.has(i, TileFlag.Fragile)) return false;
      const p = grid.pos(i);
      return DIRS.some(([dx, dz]) => grid.has(grid.idx(p.x + dx, p.z + dz), TileFlag.Chasm));
    })[0];
    if (edge === undefined) throw new Error('no edge');
    const p = grid.pos(edge);
    const c = grid.tileCenter(p.x, p.z);
    const out = DIRS.find(([dx, dz]) => grid.has(grid.idx(p.x + dx, p.z + dz), TileFlag.Chasm));
    if (!out) throw new Error('no way out');
    s.teleport(c.x, c.z);
    for (let t = 0; t < 60 && !s.fall; t++) s.tick({ moveX: out[0], moveZ: out[1] });
    expect(s.fall).not.toBeNull();
    s.advance(FALL_TICKS + 1, IDLE);
    expect(lost).toEqual([{ reason: 'fell' }]);
    expect(s.goals?.runtime('ember')?.state.ember).toBe('fire');
    expect(s.goals?.carrying()).toBe(false);
    expect(useAt(s, 'lantern/ember')).toBe(true);
  });

  it('a lit torch keeps a new ember after the carried one goes out', () => {
    const s = sim(11);
    const sites = sitesOf(s);
    const ember = s.goals?.runtime('ember');
    expect(useAt(s, 'lantern/ember')).toBe(true);
    // Nothing is lit by walking past without the ember.
    expect(ember?.state.torches).toEqual([false, false, false]);
    const torch = sites.torches[1];
    if (!torch) throw new Error('no torch');
    walkPath(s, torch);
    expect(ember?.state.torches).toEqual([true, true, false]);
    s.shake.force('ember-out');
    waitForShake(s);
    expect(ember?.state.ember).toBe('fire');
    // The new ember glows in the highest lit torch, not down at the campfire.
    s.teleport(sites.fire.x, sites.fire.z);
    s.tick(IDLE);
    s.tick({ ...IDLE, pressed: new Set(['interact']) });
    expect(ember?.state.ember).toBe('fire');
    expect(useAt(s, 'lantern/ember')).toBe(true);
    expect(Math.hypot(s.player.x - torch.x, s.player.z - torch.z)).toBeLessThan(1.4);
  });

  it('a torch is lit only from its own stretch of the ledge, not from the turn above or below', () => {
    let tried = 0;
    for (let seed = 0; seed < 30; seed++) {
      const s = sim(seed);
      const sites = sitesOf(s);
      const ember = s.goals?.runtime('ember');
      const { grid } = s.world;
      sites.torches.forEach((torch, k) => {
        const level = heightAt(s.world, torch.x, torch.z);
        const away = grid
          .indices((i) => grid.has(i, TileFlag.Walkable) && !grid.has(i, TileFlag.Chasm))
          .map((i) => grid.tileCenter(grid.pos(i).x, grid.pos(i).z))
          .find(
            (c) =>
              Math.hypot(c.x - torch.x, c.z - torch.z) <= TORCH_REACH &&
              Math.abs(heightAt(s.world, c.x, c.z) - level) >= 2,
          );
        if (!away) return;
        tried++;
        if (ember?.state.ember !== 'carried') expect(useAt(s, 'lantern/ember')).toBe(true);
        s.teleport(away.x, away.z);
        s.tick(IDLE);
        expect(ember?.state.torches[k], `seed ${seed} torch ${k}`).toBe(false);
        s.teleport(torch.x, torch.z);
        s.tick(IDLE);
        expect(ember?.state.torches[k], `seed ${seed} torch ${k}`).toBe(true);
      });
    }
    expect(tried).toBeGreaterThan(0);
  });

  it('a shake douses the carried ember; it can be fetched again', () => {
    const s = sim(10);
    const ev = GENERAL_EVENTS.find((e) => e.id === 'ember-out');
    if (!ev) throw new Error('no ember-out');
    expect(ev.weight(s)).toBe(0);
    expect(useAt(s, 'lantern/ember')).toBe(true);
    expect(ev.weight(s)).toBeGreaterThan(0);
    const lost = events(s, 'ember:lost');
    s.shake.force('ember-out');
    waitForShake(s);
    expect(s.shake.lastEvent).toBe('ember-out');
    expect(lost).toEqual([{ reason: 'shake' }]);
    expect(s.goals?.runtime('ember')?.state.ember).toBe('fire');
    solveGoal(s, 'lantern');
    expect(s.goals?.get('lantern')?.status).toBe('done');
  });

  it('three Kūčių items, one at a time, onto the table; then the shard', () => {
    const s = sim(11);
    const sites = sitesOf(s);
    solveGoal(s, 'lantern');
    waitForShake(s);
    const k = s.goals?.runtime('kucios');
    if (!k) throw new Error('no table goal');
    expect(k.state.items.map((t) => t.item)).toEqual(KUCIOS_ITEMS);
    expect(useAt(s, 'table/item:0')).toBe(true);
    // Two hands, one thing: neither another item nor an ornament now.
    expect(s.interactions.get('table/item:1')?.enabled()).toBe(false);
    expect(s.interactions.get('spruce/straw:0')?.enabled()).toBe(false);
    expect(useAt(s, 'table/table')).toBe(true);
    expect(k.state.placed).toBe(1);
    solveGoal(s, 'table');
    expect(s.goals?.get('table')?.status).toBe('done');
    const shard = s.goals?.shards.find((x) => x.goal === 'table');
    expect(shard).toMatchObject(sites.shards.table);
    expect(shard?.fromY).toBeGreaterThan(sites.floor);
  });

  it('three ornaments from the far ledges onto the crooked spruce; then the shard', () => {
    const s = sim(12);
    const sites = sitesOf(s);
    solveGoal(s, 'lantern');
    const hung = events(s, 'straw:placed');
    solveGoal(s, 'spruce');
    expect(hung.length).toBeGreaterThanOrEqual(3);
    expect(s.goals?.get('spruce')?.status).toBe('done');
    expect(s.goals?.shards.find((x) => x.goal === 'spruce')).toMatchObject(sites.shards.spruce);
  });

  it("debug autoplay solves one carry goal while the elf still holds the other one's thing", () => {
    const s = sim(7);
    solveGoal(s, 'lantern');
    waitForShake(s);
    expect(useAt(s, 'spruce/straw:0')).toBe(true);
    solveGoal(s, 'table');
    expect(s.goals?.get('table')?.status).not.toBe('active');
    expect(s.goals?.get('spruce')?.status).toBe('active');
  });

  it('a Kūčių item or an ornament carried into the abyss is back where it lay', () => {
    const s = sim(13);
    solveGoal(s, 'lantern');
    waitForShake(s);
    const lost = events(s, 'straw:lost');
    expect(useAt(s, 'spruce/straw:1')).toBe(true);
    const { grid } = s.world;
    const edge = grid.indices((i) => {
      if (!grid.has(i, TileFlag.Walkable) || grid.has(i, TileFlag.Fragile)) return false;
      const p = grid.pos(i);
      return DIRS.some(([dx, dz]) => grid.has(grid.idx(p.x + dx, p.z + dz), TileFlag.Chasm));
    })[0] as number;
    const p = grid.pos(edge);
    const c = grid.tileCenter(p.x, p.z);
    const out = DIRS.find(([dx, dz]) => grid.has(grid.idx(p.x + dx, p.z + dz), TileFlag.Chasm));
    s.teleport(c.x, c.z);
    for (let t = 0; t < 60 && !s.fall; t++) s.tick({ moveX: out?.[0] ?? 0, moveZ: out?.[1] ?? 0 });
    s.advance(FALL_TICKS + 1, IDLE);
    expect(lost).toEqual([{ index: 1 }]);
    const straw = s.goals?.runtime('ornaments')?.state.straws[1];
    expect(straw).toMatchObject({ state: 'ground', x: straw?.home.x, z: straw?.home.z });
  });

  it('debug autoplay finishes globe 4 for many seeds', () => {
    for (let seed = 0; seed < 25; seed++) {
      const s = sim(seed);
      solveAll(s);
      expect(s.goals?.complete, `seed ${seed}`).toBe(true);
    }
  }, 30_000);
});

describe('globe 4 shakes', () => {
  /** A cave run with the lantern lit, no shake running. */
  function opened(seed: number): Simulation {
    const s = sim(seed);
    solveGoal(s, 'lantern');
    waitForShake(s);
    return s;
  }

  it('an item slides off the table onto a lower terrace the elf can reach', () => {
    const s = opened(14);
    const sites = sitesOf(s);
    const k = s.goals?.runtime('kucios');
    if (!k) throw new Error('no table goal');
    const ev = GENERAL_EVENTS.find((e) => e.id === 'item-slide');
    if (!ev) throw new Error('no item-slide');
    expect(ev.weight(s)).toBe(0);
    expect(useAt(s, 'table/item:0')).toBe(true);
    expect(useAt(s, 'table/table')).toBe(true);
    expect(ev.weight(s)).toBeGreaterThan(0);
    s.shake.force('item-slide');
    waitForShake(s);
    expect(k.state.placed).toBe(0);
    const item = k.state.items[0];
    expect(item?.state).toBe('ground');
    const spot = sites.itemSpots.find((p) => p.x === item?.x && p.z === item.z);
    expect(spot).toBeDefined();
    expect(heightAt(s.world, item?.x ?? 0, item?.z ?? 0)).toBeLessThan(sites.floor);
    const open = caveReach(s.world, true);
    expect(open[s.world.grid.worldToIndex(item?.x ?? 0, item?.z ?? 0)]).toBe(1);
    solveGoal(s, 'table');
    expect(s.goals?.get('table')?.status).toBe('done');
  });

  it('an ornament falls off the spruce onto the cave floor', () => {
    const s = opened(15);
    const sites = sitesOf(s);
    const o = s.goals?.runtime('ornaments');
    if (!o) throw new Error('no spruce goal');
    expect(useAt(s, 'spruce/straw:2')).toBe(true);
    expect(useAt(s, 'spruce/spruce')).toBe(true);
    s.shake.force('straw-fall');
    waitForShake(s);
    expect(s.shake.lastEvent).toBe('straw-fall');
    const straw = o.state.straws[2];
    expect(straw?.state).toBe('ground');
    expect(sites.strawFloor.some((p) => p.x === straw?.x && p.z === straw.z)).toBe(true);
    solveGoal(s, 'spruce');
    expect(s.goals?.get('spruce')?.status).toBe('done');
  });

  it('a snow slab blocks a ramp foot for a moment, never on the elf, never for good', () => {
    for (let seed = 0; seed < 10; seed++) {
      const s = sim(seed);
      const sites = sitesOf(s);
      const before = s.world.obstacles.length;
      const cleared = events(s, 'slab:cleared');
      s.shake.force('snow-slab');
      s.advance(Math.round(0.8 * 60) + Math.round(0.5 * 60) + 1, IDLE);
      expect(s.shake.lastEvent).toBe('snow-slab');
      const [slab] = slabsOf(s);
      if (!slab) throw new Error('no slab');
      expect(sites.slabSpots.some((p) => p.x === slab.x && p.z === slab.z)).toBe(true);
      expect(Math.hypot(slab.x - s.player.x, slab.z - s.player.z)).toBeGreaterThan(2.5);
      expect(s.world.obstacles).toHaveLength(before + 1);
      s.advance(SLAB_TIME * 60 + 2, IDLE);
      expect(cleared, `seed ${seed}`).toHaveLength(1);
      expect(slabsOf(s)).toHaveLength(0);
      expect(s.world.obstacles).toHaveLength(before);
    }
  });

  it('a tumble never throws the elf into the abyss nor onto fragile ice', () => {
    const tumble = GENERAL_EVENTS.find((e) => e.id === 'elf-tumble');
    if (!tumble) throw new Error('no elf-tumble');
    for (let seed = 0; seed < 8; seed++) {
      const s = sim(seed);
      const { grid } = s.world;
      const edges = grid.indices((i) => {
        if (!grid.has(i, TileFlag.Walkable) || grid.has(i, TileFlag.Fragile)) return false;
        const p = grid.pos(i);
        return DIRS.some(([dx, dz]) => {
          const j = grid.idx(p.x + dx, p.z + dz);
          return grid.has(j, TileFlag.Chasm) || grid.has(j, TileFlag.Fragile);
        });
      });
      for (const i of edges.slice(0, 40)) {
        const p = grid.pos(i);
        const c = grid.tileCenter(p.x, p.z);
        for (const [dx, dz] of DIRS) {
          s.teleport(c.x, c.z);
          const falls = events(s, 'player:fall');
          tumble.apply(s, createRng(1), { x: dx, z: dz });
          s.advance(90, IDLE);
          expect(falls, `seed ${seed} tile ${i}`).toEqual([]);
          expect(s.fall).toBeNull();
          const at = grid.worldToIndex(s.player.x, s.player.z);
          expect(grid.has(at, TileFlag.Fragile), `seed ${seed} tile ${i}`).toBe(false);
        }
      }
    }
  });

  it('in a plain run the second and third shake find something to knock off the table or spruce', () => {
    const knock = GENERAL_EVENTS.filter((e) => e.id === 'item-slide' || e.id === 'straw-fall');
    for (let seed = 0; seed < 10; seed++) {
      const s = sim(seed);
      const can: boolean[] = [];
      s.events.on('shake:start', () => can.push(knock.some((e) => e.weight(s) > 0)));
      solveAll(s);
      collectShards(s);
      expect(can, `seed ${seed}`).toEqual([false, true, true]);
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
      expect(seen.length).toBeGreaterThanOrEqual(2);
      for (const id of seen) {
        expect(['ember-out', 'item-slide', 'straw-fall', 'snow-slab', 'elf-tumble']).toContain(id);
      }
      // The Grinch stops shaking once the last shard is in.
      const count = s.shake.count;
      s.advance(600, IDLE);
      expect(s.shake.count).toBe(count);
    }
  });
});

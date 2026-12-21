import { describe, expect, it } from 'vitest';
import { DISRUPTIONS } from '../disruptions';
import { generateWorld } from '../world/generate';
import { worldHash } from '../world/shared';
import { TileFlag, TileGrid } from '../world/grid';
import { DROP_BACK, emptyHeightMap, heightAt, RAIL_X, setFlat, setRamp } from '../world/height';
import { generateLakes } from '../world/lakes';
import type { WorldData } from '../world/types';
import { FALL_TIME, Simulation } from './simulation';

const R = 7;
const FALL_TICKS = Math.round(FALL_TIME * 60);

/**
 * A small world with walkable height (tile coordinates, centre (7, 7)):
 * plateau A at level 0 (x 2..6, z 5..9) with a ramp on (6, 7) up to a 2-tile rope bridge at
 * level 1 ((7, 7), (8, 7)), plateau B at level 1 (x 9..12, z 5..9), a 1 m block on (4, 10) and
 * the abyss everywhere else.
 */
function heightWorld(): WorldData {
  const grid = new TileGrid(R);
  const levels = new Uint8Array(grid.flags.length);
  const heights = emptyHeightMap(grid.flags.length, 1, 8);
  const floor = (x: number, z: number, y: number): number => {
    const i = grid.idx(x, z);
    grid.setFlag(i, TileFlag.Chasm, false);
    grid.setFlag(i, TileFlag.Walkable, true);
    levels[i] = y;
    setFlat(heights, i, y);
    return i;
  };
  for (const i of grid.indices()) grid.setFlag(i, TileFlag.Chasm, true);
  for (let x = 2; x <= 6; x++) for (let z = 5; z <= 9; z++) floor(x, z, 0);
  for (let x = 9; x <= 12; x++) for (let z = 5; z <= 9; z++) floor(x, z, 1);
  floor(4, 10, 1);
  setRamp(heights, grid.idx(6, 7), 0, 1, 1, 0);
  for (const x of [7, 8]) heights.rails[floor(x, 7, 1)] = RAIL_X;
  const spawn = grid.tileCenter(4, 7);
  return {
    seed: 1,
    theme: 'forest',
    grid,
    levels,
    spawn,
    tree: null,
    houses: [],
    rocks: [],
    obstacles: [],
    protectedTiles: new Set([grid.idx(4, 7)]),
    trees: [],
    props: [],
    sites: null,
    lakes: null,
    bridges: null,
    cave: null,
    overhangs: [],
    chokepoints: [],
    laterFloor: [],
    heights,
    fallback: false,
  };
}

const at = (x: number, z: number) => ({ x: x - R, z: z - R });

function walk(sim: Simulation, moveX: number, moveZ: number, ticks: number): void {
  for (let i = 0; i < ticks; i++) sim.tick({ moveX, moveZ });
}

describe('walkable height (globe 3 core)', () => {
  it('climbs the ramp onto the bridge and the far plateau, a metre up', () => {
    const sim = new Simulation({ seed: 1, world: heightWorld() });
    const start = at(5, 7);
    sim.teleport(start.x, start.z);
    expect(sim.player.y).toBe(0);
    let last = 0;
    for (let i = 0; i < 90; i++) {
      sim.tick({ moveX: 1, moveZ: 0 });
      // Never a jump: the ground rises smoothly up the ramp.
      expect(sim.player.y).toBeGreaterThanOrEqual(last - 1e-9);
      expect(sim.player.y - last).toBeLessThan(0.1);
      last = sim.player.y;
    }
    expect(sim.fall).toBeNull();
    expect(sim.player.x).toBeGreaterThan(at(9, 7).x);
    expect(sim.player.y).toBe(1);
    expect(heightAt(sim.world, at(6, 7).x, at(6, 7).z)).toBeCloseTo(0.5, 6);
  });

  it('a 1 m cliff is a wall: the elf cannot step up onto the block', () => {
    const sim = new Simulation({ seed: 1, world: heightWorld() });
    const start = at(4, 9);
    sim.teleport(start.x, start.z);
    walk(sim, 0, 1, 60);
    expect(sim.player.z).toBeCloseTo(at(4, 9).z + 0.5 - 0.35, 6);
    expect(sim.player.y).toBe(0);
  });

  it('hops down a marked ledge but cannot climb back up it', () => {
    const world = heightWorld();
    const block = world.grid.idx(4, 10);
    if (!world.heights) throw new Error('no heights');
    world.heights.drops[block] = DROP_BACK;
    const sim = new Simulation({ seed: 1, world });
    const top = at(4, 10);
    sim.teleport(top.x, top.z);
    expect(sim.player.y).toBe(1);
    walk(sim, 0, -1, 30);
    expect(sim.fall).toBeNull();
    expect(sim.player.y).toBe(0);
    expect(sim.player.z).toBeLessThan(at(4, 9).z + 0.5);
    // Back towards the ledge: a wall again from below.
    walk(sim, 0, 1, 60);
    expect(sim.player.z).toBeCloseTo(at(4, 9).z + 0.5 - 0.35, 6);
    expect(sim.player.y).toBe(0);
  });

  it('does not use a target on the ledge above, even if it is in horizontal reach', () => {
    const sim = new Simulation({ seed: 1, world: heightWorld() });
    const start = at(4, 9);
    sim.teleport(start.x, start.z);
    let used = false;
    sim.interactions.add({
      id: 'top',
      ...at(4, 10),
      radius: 1.35,
      verb: 'act.light',
      enabled: () => true,
      act: () => {
        used = true;
      },
    });
    sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
    expect(sim.focus).toBeNull();
    expect(used).toBe(false);
  });

  it('the sides of a ramp and the rope rails of a bridge are walls', () => {
    const sim = new Simulation({ seed: 1, world: heightWorld() });
    const side = at(6, 8);
    sim.teleport(side.x, side.z);
    walk(sim, 0, -1, 40);
    expect(sim.player.z).toBeGreaterThanOrEqual(at(6, 8).z - 0.5 + 0.35 - 1e-9);
    const bridge = at(7, 7);
    sim.teleport(bridge.x, bridge.z);
    walk(sim, 0, 1, 40);
    expect(sim.fall).toBeNull();
    expect(sim.player.z).toBeCloseTo(bridge.z + 0.15, 6);
    expect(sim.player.y).toBe(1);
  });

  it('stepping into the abyss drops the elf and puts him back on solid ground after 1.2 s', () => {
    const sim = new Simulation({ seed: 1, world: heightWorld() });
    const falls: number[] = [];
    const respawns: string[] = [];
    sim.events.on('player:fall', () => falls.push(sim.clock.tick));
    sim.events.on('player:respawn', (e) => respawns.push(e.reason));
    const start = at(3, 7);
    sim.teleport(start.x, start.z);
    sim.tick({ moveX: 0, moveZ: 0 });
    let t = 0;
    while (!sim.fall && t++ < 120) sim.tick({ moveX: -1, moveZ: 0 });
    const fall = sim.fall;
    if (!fall) throw new Error('the elf did not fall');
    expect(falls).toHaveLength(1);
    const x = sim.player.x;
    // Locked while falling: input does nothing, the drawn height drops.
    walk(sim, 1, 0, FALL_TICKS - 1);
    expect(sim.player.x).toBe(x);
    expect(sim.player.y).toBeLessThan(-8);
    expect(sim.fall).not.toBeNull();
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.fall).toBeNull();
    expect(respawns).toEqual(['fell']);
    // Back on the last spot with solid ground a full tile all around: ≥ 1 m from the edge.
    const p = sim.player;
    expect(p.x).toBeGreaterThanOrEqual(at(3, 7).x - 0.5);
    expect(p.x - (at(2, 7).x - 0.5)).toBeGreaterThanOrEqual(1);
    expect(p.y).toBe(0);
  });

  it('respawns where the elf last stood safely, never on a bridge', () => {
    const sim = new Simulation({ seed: 1, world: heightWorld() });
    const plateau = at(10, 7);
    sim.teleport(plateau.x, plateau.z);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.lastSafe).toEqual(plateau);
    // On the bridge, then off its open end back onto the ramp side… and down the far edge.
    const bridge = at(8, 7);
    sim.teleport(bridge.x, bridge.z);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.lastSafe).toEqual(plateau);
    const edge = at(12, 5);
    sim.teleport(edge.x, edge.z);
    let t = 0;
    while (!sim.fall && t++ < 60) sim.tick({ moveX: 0, moveZ: -1 });
    expect(sim.fall).not.toBeNull();
    sim.advance(FALL_TICKS);
    expect(sim.player.x).toBe(plateau.x);
    expect(sim.player.z).toBe(plateau.z);
    expect(sim.player.y).toBe(1);
  });

  it('a push (tumble, icicle) never throws the elf into the abyss', () => {
    const sim = new Simulation({ seed: 1, world: heightWorld() });
    const edge = at(2, 7);
    sim.teleport(edge.x, edge.z);
    const falls: unknown[] = [];
    sim.events.on('player:fall', (e) => falls.push(e));
    sim.knockback(-11, 0);
    sim.stun(1.2);
    sim.advance(90);
    // A fall is over (and the elf respawned) within 90 ticks: count the events, not the end state.
    expect(falls).toEqual([]);
    expect(sim.fall).toBeNull();
    expect(sim.player.x).toBeGreaterThanOrEqual(at(2, 7).x - 0.5);
  });

  it('„Grįžti prie laužo“ during a fall cancels it and returns to the spawn', () => {
    const sim = new Simulation({ seed: 1, world: heightWorld() });
    const start = at(2, 7);
    sim.teleport(start.x, start.z);
    let t = 0;
    while (!sim.fall && t++ < 60) sim.tick({ moveX: -1, moveZ: 0 });
    expect(sim.fall).not.toBeNull();
    sim.respawn('manual');
    expect(sim.fall).toBeNull();
    expect(sim.player).toMatchObject({ x: sim.world.spawn.x, z: sim.world.spawn.z, y: 0 });
  });

  it('leaves the flat globes exactly as they were (golden hashes)', () => {
    // The lakes' from before height; the forest's since its glade and lone house (trukdis #15).
    const worlds: Record<string, number> = {};
    for (const s of [0, 7, 12345]) {
      worlds[`forest:${s}`] = worldHash(generateWorld({ seed: s }));
      worlds[`lakes:${s}`] = worldHash(generateLakes({ seed: s }));
    }
    expect(worlds).toEqual({
      'forest:0': 1258924635,
      'lakes:0': 2430571564,
      'forest:7': 1475307760,
      'lakes:7': 1683657781,
      'forest:12345': 3384389488,
      'lakes:12345': 257329592,
    });
    const runs: Record<string, number> = {};
    for (const g of [1, 2]) {
      for (const s of [3, 12345]) {
        const sim = new Simulation({
          seed: s,
          globeIndex: g,
          rules: DISRUPTIONS,
          activeRules: ['trukdis-01', 'trukdis-03', 'trukdis-04'],
        });
        for (let i = 0; i < 1500; i++) {
          sim.tick({ moveX: Math.sin(i * 0.011 + s), moveZ: Math.cos(i * 0.017) });
        }
        expect(sim.player.y).toBe(0);
        runs[`${g}:${s}`] = sim.stateHash();
      }
    }
    expect(runs).toEqual({
      '1:3': 2778613156,
      '1:12345': 2734364394,
      '2:3': 3458918408,
      '2:12345': 3975137958,
    });
  });
});

describe('the bridges globe in the simulation', () => {
  it('a long random walk falls and climbs but always stands on floor afterwards', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const sim = new Simulation({ seed, globeIndex: 3 });
      expect(sim.world.theme).toBe('bridges');
      let falls = 0;
      sim.events.on('player:fall', () => falls++);
      for (let i = 0; i < 4000; i++) {
        sim.tick({ moveX: Math.sin(i * 0.013 + seed), moveZ: Math.cos(i * 0.007 * (seed + 1)) });
        const p = sim.player;
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) throw new Error(`NaN ${seed}/${i}`);
        if (sim.fall) continue;
        const t = sim.world.grid.worldToIndex(p.x, p.z);
        expect(sim.world.grid.has(t, TileFlag.Walkable), `seed ${seed} tick ${i}`).toBe(true);
        expect(p.y).toBeCloseTo(heightAt(sim.world, p.x, p.z), 9);
      }
      expect(falls, `seed ${seed}`).toBeGreaterThan(0);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { solveAll, solveGoal, useAt } from '../debug/autoplay';
import { Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';
import { bridgesReach, heightAt } from '../world/height';
import { CoalRain, FLIGHT_TICKS } from './03-angliu-lietus/logic';
import { DISRUPTIONS } from '.';

const CURSES = ['trukdis-01', 'trukdis-03', 'trukdis-04'];

describe('curses on the bridges', () => {
  it('keeps icicles for the fourth globe', () => {
    const s = new Simulation({ seed: 4, globeIndex: 3, rules: DISRUPTIONS });
    expect(s.world.theme).toBe('bridges');
    expect(s.rules.activeIds()).toEqual(expect.arrayContaining(CURSES));
    expect(s.rules.activeIds()).not.toContain('trukdis-02');
  });

  it('does not place drifts or signs on fragile ice, edges, bridges or ramps', () => {
    for (let seed = 0; seed < 80; seed++) {
      const s = new Simulation({ seed, globeIndex: 3, rules: DISRUPTIONS, activeRules: CURSES });
      const { grid, heights, bridges, protectedTiles } = s.world;
      // The two tiles beyond each end of every ramp: the way on and off the slope.
      const rampEnds = new Set<number>();
      for (const p of bridges?.pillars ?? []) {
        if (p.ramp < 0 || !heights) continue;
        const r = grid.pos(p.ramp);
        const c = heights.corners;
        const alongX = Math.abs((c[p.ramp * 4] ?? 0) - (c[p.ramp * 4 + 1] ?? 0)) > 0.01;
        for (const k of [-2, -1, 1, 2]) {
          rampEnds.add(grid.idx(r.x + (alongX ? k : 0), r.z + (alongX ? 0 : k)));
        }
      }
      // Sign posts too: none stands on the way onto a slope.
      for (const o of s.world.obstacles) {
        expect(rampEnds.has(grid.worldToIndex(o.x, o.z)), `seed ${seed}: post by a ramp`).toBe(
          false,
        );
      }
      expect(s.zones.all('drift').length, `seed ${seed}`).toBeGreaterThanOrEqual(4);
      expect(s.zones.all('reversed-sign').length, `seed ${seed}`).toBeGreaterThan(0);
      for (const zone of [...s.zones.all('drift'), ...s.zones.all('reversed-sign')]) {
        if (zone.shape.kind !== 'tiles') throw new Error('Expected tile zone');
        for (const i of zone.shape.tiles) {
          expect(protectedTiles.has(i)).toBe(false);
          expect(grid.has(i, TileFlag.Walkable)).toBe(true);
          expect(grid.has(i, TileFlag.Fragile)).toBe(false);
          expect(heights?.rails[i]).toBe(0);
          expect(bridges?.pillars.some((p) => p.ramp === i)).toBe(false);
          expect(rampEnds.has(i), `seed ${seed}: in front of a ramp`).toBe(false);
          const p = grid.pos(i);
          for (let z = p.z - 1; z <= p.z + 1; z++) {
            for (let x = p.x - 1; x <= p.x + 1; x++)
              expect(grid.has(grid.idx(x, z), TileFlag.Chasm)).toBe(false);
          }
        }
      }
    }
  });

  it('can shatter coal high on a summit, but never targets the abyss', () => {
    const s = new Simulation({ seed: 12345, globeIndex: 3 });
    const b = s.world.bridges?.beacons.find((p) => heightAt(s.world, p.x, p.z) >= 2);
    if (!b) throw new Error('No high beacon');
    const rain = new CoalRain(s.world, createRng(125));
    const { grid } = s.world;
    for (let n = 0; n < 30; n++) rain.volley(b.x, b.z);
    expect(rain.lumps.length).toBeGreaterThan(0);
    expect(rain.lumps.some((p) => heightAt(s.world, p.x, p.z) >= 2)).toBe(true);
    for (const p of rain.lumps)
      expect(grid.has(grid.worldToIndex(p.x, p.z), TileFlag.Chasm)).toBe(false);
    for (let i = 0; i < FLIGHT_TICKS; i++) rain.step(b.x, b.z, i);
    expect(rain.level).toBeGreaterThan(0);
  });

  it('the bridges can be finished with the first three eligible curses active', () => {
    for (let seed = 0; seed < 20; seed++) {
      const sim = new Simulation({ seed, globeIndex: 3, rules: DISRUPTIONS, activeRules: CURSES });
      solveAll(sim);
      expect(sim.goals?.complete, `seed ${seed}`).toBe(true);
    }
  });

  it('keeps three reachable parts clear of signs, whichever curse comes first', () => {
    const tileOf = (s: Simulation, x: number, z: number): number => s.world.grid.worldToIndex(x, z);
    const tilesOf = (s: Simulation, tag: string): Set<number> =>
      new Set(
        s.zones.all(tag).flatMap((z) => (z.shape.kind === 'tiles' ? [...z.shape.tiles] : [])),
      );
    for (let seed = 0; seed < 150; seed++) {
      for (const order of [
        [...CURSES, 'trukdis-05'],
        ['trukdis-05', ...CURSES],
      ]) {
        const s = new Simulation({ seed, globeIndex: 3, rules: DISRUPTIONS, activeRules: [] });
        for (const id of order) s.rules.activate(id);
        const keys = [...s.interactions.all()].filter((it) => it.id.startsWith('trukdis-05/key:'));
        expect(keys, `seed ${seed}`).toHaveLength(3);
        const signs = tilesOf(s, 'reversed-sign');
        const drifts = tilesOf(s, 'drift');
        const before = bridgesReach(s.world, false);
        const after = bridgesReach(s.world, true);
        const finish = s.world.bridges?.bridgeShard;
        if (!finish) throw new Error('No bridge repair finish');
        const canRepair = after[tileOf(s, finish.x, finish.z)] === 1;
        const reachable = canRepair ? after : before;
        for (const k of keys) {
          const tile = tileOf(s, k.x, k.z);
          expect(reachable[tile], `seed ${seed}: blocked key`).toBe(1);
          expect(signs.has(tile), `seed ${seed}: key in a sign`).toBe(false);
          if (order[0] === 'trukdis-05') expect(drifts.has(tile)).toBe(false);
        }
      }
    }
  });

  it('uses the repaired bridge to spread the key search beyond the camp', () => {
    const s = new Simulation({ seed: 57, globeIndex: 3, rules: DISRUPTIONS });
    const before = bridgesReach(s.world, false);
    const parts = [...s.interactions.all()].filter((it) => it.id.startsWith('trukdis-05/key:'));
    expect(parts).toHaveLength(3);
    expect(parts.some((p) => !before[s.world.grid.worldToIndex(p.x, p.z)])).toBe(true);
    solveGoal(s, 'bridge');
    expect(s.goals?.get('bridge')?.status).toBe('done');
    for (const part of parts) expect(useAt(s, part.id)).toBe(true);
    expect(useAt(s, 'trukdis-05/gate')).toBe(true);
  });
});

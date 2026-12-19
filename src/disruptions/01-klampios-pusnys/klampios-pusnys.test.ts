import { describe, expect, it } from 'vitest';
import { DT } from '../../core/loop';
import { createRng } from '../../core/rng';
import { PLAYER_ID, PLAYER_RADIUS, Simulation } from '../../sim/simulation';
import { createFlatWorld } from '../../world/flatWorld';
import { TileFlag } from '../../world/grid';
import rule, { DRIFT_TAG } from '.';
import {
  EASE_TICKS,
  FOOT_OFFSET,
  FootprintTrail,
  MOUND_RADIUS,
  MOUND_Y,
  STRIDE,
  forbiddenTiles,
  generateDrifts,
  moundHeight,
  moundScaleY,
  stepFactor,
} from './logic';

const BASE = 4;

function simInDrift(seed = 3): { sim: Simulation; x: number; z: number } {
  const sim = new Simulation({ seed, rules: [rule], activeRules: [rule.id] });
  const zone = sim.zones.all(DRIFT_TAG)[0];
  if (zone?.shape.kind !== 'tiles') throw new Error('expected a tile drift');
  const tile = zone.shape.tiles[0];
  if (tile === undefined) throw new Error('empty drift');
  const p = sim.world.grid.pos(tile);
  const c = sim.world.grid.tileCenter(p.x, p.z);
  sim.teleport(c.x, c.z);
  return { sim, x: c.x, z: c.z };
}

function speed(sim: Simulation): number {
  return sim.stats.get('player.moveSpeed', PLAYER_ID);
}

describe('trukdis-01 Klampios pusnys', () => {
  it('is active in the lakes and on the bridges, and creates drift zones', () => {
    for (const globeIndex of [2, 3]) {
      const own = new Simulation({ seed: 1, globeIndex, rules: [rule] });
      expect(own.rules.activeIds()).toContain(rule.id);
    }
    const sim = new Simulation({ seed: 1, rules: [rule], activeRules: [rule.id] });
    expect(sim.rules.activeIds()).toEqual(['trukdis-01']);
    expect(sim.zones.all(DRIFT_TAG).length).toBeGreaterThanOrEqual(4);
  });

  it('halves speed exactly once the 9-tick ease is done', () => {
    const { sim } = simInDrift();
    sim.advance(EASE_TICKS - 1);
    expect(speed(sim)).toBeGreaterThan(BASE * 0.5);
    sim.advance(1);
    expect(speed(sim)).toBe(BASE * 0.5);
    sim.advance(100);
    expect(speed(sim)).toBe(BASE * 0.5);
  });

  it('really moves the elf at half speed inside a drift', () => {
    const { sim, x } = simInDrift();
    sim.advance(EASE_TICKS);
    sim.advance(1, { moveX: 1, moveZ: 0 });
    expect(sim.player.x - x).toBeCloseTo(BASE * 0.5 * DT, 12);
    expect(sim.player.speed).toBeCloseTo(BASE * 0.5, 9);
  });

  it('does not stack when drifts overlap', () => {
    const { sim, x, z } = simInDrift();
    sim.zones.add({
      tags: [DRIFT_TAG],
      shape: { kind: 'circle', x, z, r: 1 },
      source: 'test',
    });
    expect(sim.zones.at(x, z, DRIFT_TAG).length).toBeGreaterThanOrEqual(2);
    sim.advance(EASE_TICKS * 3);
    expect(speed(sim)).toBe(BASE * 0.5);
  });

  it('halves whatever speed the elf has outside (e.g. with a speed blessing)', () => {
    const { sim } = simInDrift();
    sim.stats.addModifier({
      id: 'blessing:fast',
      stat: 'player.moveSpeed',
      phase: 'mul',
      op: 'mul',
      value: 1.5,
      source: 'test',
    });
    sim.advance(EASE_TICKS);
    expect(speed(sim)).toBe(BASE * 1.5 * 0.5);
  });

  it('restores full speed after leaving the drift', () => {
    const { sim } = simInDrift();
    sim.advance(EASE_TICKS);
    const spawn = sim.world.spawn;
    sim.teleport(spawn.x, spawn.z);
    expect(sim.zones.any(spawn.x, spawn.z, DRIFT_TAG)).toBe(false);
    sim.advance(EASE_TICKS);
    expect(speed(sim)).toBe(BASE);
  });

  it('leaves no trace when switched off', () => {
    const { sim } = simInDrift();
    sim.advance(EASE_TICKS);
    sim.rules.deactivate('trukdis-01');
    expect(sim.zones.all().length).toBe(0);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.tickHookCount()).toBe(0);
    expect(speed(sim)).toBe(BASE);
  });

  it('never covers spawn, doorsteps or obstacles across 200 seeds', () => {
    for (let seed = 0; seed < 200; seed++) {
      const sim = new Simulation({ seed, rules: [rule], activeRules: [rule.id] });
      const forbidden = forbiddenTiles(sim.world);
      const spawnTile = sim.world.grid.worldToIndex(sim.world.spawn.x, sim.world.spawn.z);
      for (const zone of sim.zones.all(DRIFT_TAG)) {
        if (zone.shape.kind !== 'tiles') throw new Error('expected a tile drift');
        for (const tile of zone.shape.tiles) {
          expect(forbidden.has(tile)).toBe(false);
          expect(tile).not.toBe(spawnTile);
        }
      }
    }
  });

  it('keeps every drift tile reachable for the elf (not inside a house or the tree)', () => {
    for (let seed = 0; seed < 50; seed++) {
      const world = createFlatWorld(seed);
      for (const tile of generateDrifts(world, createRng(seed).fork('drift-test'), 6).flat()) {
        const p = world.grid.pos(tile);
        const c = world.grid.tileCenter(p.x, p.z);
        for (const o of world.obstacles) {
          expect(Math.hypot(c.x - o.x, c.z - o.z)).toBeGreaterThanOrEqual(o.r + PLAYER_RADIUS);
        }
      }
    }
  });

  it('puts most drifts on roads', () => {
    let onRoad = 0;
    let total = 0;
    for (let seed = 0; seed < 200; seed++) {
      const sim = new Simulation({ seed, rules: [rule], activeRules: [rule.id] });
      for (const z of sim.zones.all(DRIFT_TAG)) {
        if (z.shape.kind !== 'tiles') continue;
        total++;
        if (z.shape.tiles.some((t) => sim.world.grid.has(t, TileFlag.Road))) onRoad++;
      }
    }
    expect(onRoad / total).toBeGreaterThan(0.6);
  });

  it('stepFactor lands exactly on its target', () => {
    let f = 1;
    for (let i = 0; i < EASE_TICKS; i++) f = stepFactor(f, 0.5);
    expect(f).toBe(0.5);
    for (let i = 0; i < EASE_TICKS; i++) f = stepFactor(f, 1);
    expect(f).toBe(1);
  });

  it('leaves a footprint every stride inside a drift, alternating feet', () => {
    const trail = new FootprintTrail();
    const prints = [];
    for (let i = 0; i <= 100; i++) {
      const p = trail.update(i * 0.02, 0, true);
      if (p) prints.push(p);
    }
    expect(prints.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < prints.length; i++) {
      const gap = (prints[i]?.x ?? 0) - (prints[i - 1]?.x ?? 0);
      expect(gap).toBeGreaterThanOrEqual(STRIDE - 0.02 - 1e-9);
      expect(gap).toBeLessThanOrEqual(STRIDE + 0.02 + 1e-9);
    }
    expect(prints[0]?.angle).toBeCloseTo(Math.PI / 2, 9);
    expect(Math.abs(prints[0]?.z ?? 0)).toBeCloseTo(FOOT_OFFSET, 9);
    expect(Math.sign(prints[0]?.z ?? 0)).toBe(-Math.sign(prints[1]?.z ?? 0));
  });

  it('counts the path walked, not the distance from the last print', () => {
    const trail = new FootprintTrail();
    const square = [
      [0, 0],
      [0.2, 0],
      [0.2, 0.2],
      [0, 0.2],
    ] as const;
    let prints = 0;
    for (let lap = 0; lap < 5; lap++) {
      for (const [x, z] of square) if (trail.update(x, z, true)) prints++;
    }
    // 19 sides of 0.2 m after the first sample = 3.8 m walked
    expect(prints).toBe(Math.floor((19 * 0.2) / STRIDE + 1e-9));
  });

  it('leaves no footprints outside drifts or across a teleport', () => {
    const trail = new FootprintTrail();
    for (let i = 0; i <= 100; i++) expect(trail.update(i * 0.02, 0, false)).toBeNull();
    expect(trail.update(0, 0, true)).toBeNull();
    expect(trail.update(5, 5, true)).toBeNull();
    expect(trail.update(5 + STRIDE, 5, true)).not.toBeNull();
  });

  it('puts footprints on top of the drawn mound', () => {
    const world = createFlatWorld(3);
    const [tile] = generateDrifts(world, createRng(3).fork('drift-test'), 1).flat();
    if (tile === undefined) throw new Error('empty drift');
    const p = world.grid.pos(tile);
    const c = world.grid.tileCenter(p.x, p.z);
    const tiles = new Set([tile]);
    expect(moundHeight(world, tiles, c.x, c.z)).toBeCloseTo(
      moundScaleY(tile) * MOUND_RADIUS + MOUND_Y,
      9,
    );
    expect(moundHeight(world, tiles, c.x + MOUND_RADIUS, c.z)).toBe(0);
    expect(moundHeight(world, new Set<number>(), c.x, c.z)).toBe(0);
  });
});

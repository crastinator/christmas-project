import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { isoAzimuth, screenToWorld } from '../../input/iso';
import { EDGE_MARGIN, Simulation } from '../../sim/simulation';
import { createFlatWorld } from '../../world/flatWorld';
import rule from '.';
import {
  COOLDOWN_TICKS,
  REVERSE_TICKS,
  SIGN_COUNT,
  SPAWN_CLEARANCE,
  SignSwap,
  placeSigns,
  reachable,
} from './logic';

/** Puts the elf on a sign and runs one still tick so the rule sees it step on. */
function stepOnSign(sim: Simulation): void {
  const tile = sim.zones.all('reversed-sign')[0]?.shape;
  if (tile?.kind !== 'tiles') throw new Error('no sign');
  const p = sim.world.grid.pos(tile.tiles[0] ?? -1);
  const c = sim.world.grid.tileCenter(p.x, p.z);
  sim.teleport(c.x, c.z);
  sim.tick({ moveX: 0, moveZ: 0 });
}

/** Walks one tick "screen right" under camera step `cam` and returns the world move made. */
function walkRight(sim: Simulation, cam: number): { x: number; z: number } {
  const a = isoAzimuth(cam);
  const d = screenToWorld(1, 0, a);
  const before = { x: sim.player.x, z: sim.player.z };
  sim.tick({ moveX: d.x, moveZ: d.z, camAzimuth: a });
  return { x: sim.player.x - before.x, z: sim.player.z - before.z };
}

describe('trukdis-04 Apversti ženklai', () => {
  it('swaps for exactly 5 s (300 ticks) after stepping on a sign', () => {
    const s = new SignSwap();
    s.step(0);
    expect(s.left).toBe(REVERSE_TICKS);
    expect(REVERSE_TICKS).toBe(300);
    let swapped = 0;
    while (s.reversed) {
      swapped++;
      s.step(-1);
    }
    expect(swapped).toBe(REVERSE_TICKS);
  });

  it('standing on a sign does not keep it going; stepping on again restarts, never stacks', () => {
    const s = new SignSwap();
    s.step(0);
    for (let i = 0; i < 100; i++) s.step(0);
    expect(s.left).toBe(REVERSE_TICKS - 100);
    s.step(-1);
    s.step(1);
    expect(s.left).toBe(REVERSE_TICKS);
    expect(s.touches).toBe(2);
    expect(s.lastSign).toBe(1);
  });

  it('signs are dead for 3 s after the swap ends', () => {
    const s = new SignSwap();
    s.step(0);
    for (let i = 0; i < REVERSE_TICKS; i++) s.step(-1);
    expect(s.reversed).toBe(false);
    expect(s.cooldown).toBe(COOLDOWN_TICKS);
    for (let i = 0; i < COOLDOWN_TICKS - 1; i++) s.step(i % 2 === 0 ? 0 : -1);
    expect(s.reversed).toBe(false);
    s.step(-1);
    expect(s.cooldown).toBe(0);
    s.step(0);
    expect(s.reversed).toBe(true);
  });

  it('turns screen right into screen left for every camera angle, then gives it back', () => {
    for (let cam = 0; cam < 4; cam++) {
      const sim = new Simulation({ seed: 7, rules: [rule], activeRules: [rule.id] });
      stepOnSign(sim);
      const a = isoAzimuth(cam);
      const right = screenToWorld(1, 0, a);
      const m = walkRight(sim, cam);
      expect(m.x * right.x + m.z * right.z).toBeLessThan(0);
      sim.advance(REVERSE_TICKS);
      const back = walkRight(sim, cam);
      expect(back.x * right.x + back.z * right.z).toBeGreaterThan(0);
    }
  });

  it('leaves up and down alone while swapped', () => {
    // A seed whose first sign has open ground around it: by a wall the elf would slide.
    const sim = new Simulation({ seed: 3, rules: [rule], activeRules: [rule.id] });
    stepOnSign(sim);
    const a = isoAzimuth(0);
    const up = screenToWorld(0, 1, a);
    const before = { x: sim.player.x, z: sim.player.z };
    sim.tick({ moveX: up.x, moveZ: up.z, camAzimuth: a });
    const mx = sim.player.x - before.x;
    const mz = sim.player.z - before.z;
    expect((mx * up.x + mz * up.z) / Math.hypot(mx, mz)).toBeCloseTo(1, 6);
  });

  it('places 3 signs away from spawn, protected tiles and each other for 500 seeds', () => {
    for (let seed = 0; seed < 500; seed++) {
      const world = createFlatWorld(seed);
      const signs = placeSigns(world, createRng(seed));
      expect(signs).toHaveLength(SIGN_COUNT);
      for (const s of signs) {
        expect(world.protectedTiles.has(s.tile)).toBe(false);
        expect(Math.hypot(s.x - world.spawn.x, s.z - world.spawn.z)).toBeGreaterThanOrEqual(
          SPAWN_CLEARANCE,
        );
      }
      expect(new Set(signs.map((s) => s.tile)).size).toBe(signs.length);
    }
  });

  it('rejects edge tiles the elf can never stand on', () => {
    const limit = 11 - EDGE_MARGIN;
    expect(reachable(0, -11, limit)).toBe(false);
    expect(reachable(0, 11, limit)).toBe(false);
    expect(reachable(0, -10, limit)).toBe(true);
    expect(reachable(7, -7, limit)).toBe(true);
  });

  it('every sign tile has a point inside the movement limit for 500 seeds', () => {
    for (let seed = 0; seed < 500; seed++) {
      const world = createFlatWorld(seed);
      const limit = world.grid.radius - EDGE_MARGIN;
      for (const s of placeSigns(world, createRng(seed))) {
        const toward = (c: number): number => Math.sign(c) * Math.max(0, Math.abs(c) - 0.499);
        const px = toward(s.x);
        const pz = toward(s.z);
        expect(Math.hypot(px, pz)).toBeLessThan(limit);
        expect(world.grid.worldToIndex(px, pz)).toBe(s.tile);
      }
    }
  });

  it('is deterministic per seed', () => {
    const run = (): string => {
      const sim = new Simulation({ seed: 33, rules: [rule], activeRules: [rule.id] });
      for (let i = 0; i < 4000; i++) sim.tick({ moveX: Math.sin(i * 0.01), moveZ: 0.5 });
      return `${sim.player.x},${sim.player.z}`;
    };
    expect(run()).toBe(run());
  });

  it('leaves nothing behind when switched off mid-swap', () => {
    const sim = new Simulation({ seed: 7, rules: [rule], activeRules: [rule.id] });
    stepOnSign(sim);
    expect(sim.inputTransforms.count()).toBe(1);
    sim.rules.deactivate('trukdis-04');
    expect(sim.inputTransforms.count()).toBe(0);
    expect(sim.zones.all('reversed-sign')).toHaveLength(0);
    expect(sim.tickHookCount()).toBe(0);
    const right = screenToWorld(1, 0, isoAzimuth(0));
    const m = walkRight(sim, 0);
    expect(m.x * right.x + m.z * right.z).toBeGreaterThan(0);
  });
});

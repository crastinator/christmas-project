import { describe, expect, it } from 'vitest';
import { DT } from '../../core/loop';
import { Simulation } from '../../sim/simulation';
import { CAVE } from '../../world/cave';
import { TileFlag } from '../../world/grid';
import { heightAt } from '../../world/height';
import type { Point } from '../../world/types';
import { createRng } from '../../core/rng';
import {
  CLIMB_SPEED,
  CLOUD_RADIUS,
  CLOUD_SPEED,
  CLOUDS,
  Fog,
  FOG_TAG,
  RELEASE_TIME,
  SPAWN_CLEARANCE,
} from './logic';
import rule from '.';

const ID = rule.id;
const RELEASE = Math.round(RELEASE_TIME / DT);

function run(globeIndex = 4, seed = 12345): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

function clouds(sim: Simulation): Point[] {
  return sim.zones.all(FOG_TAG).map((z) => {
    if (z.shape.kind !== 'circle') throw new Error('fog is a circle');
    expect(z.shape.r).toBe(CLOUD_RADIUS);
    return { x: z.shape.x, z: z.shape.z };
  });
}

/** Floor inside a cloud where the elf can stand on the cloud's own storey. */
function floorIn(sim: Simulation, fog: Fog): Point {
  const { grid, obstacles, spawn } = sim.world;
  for (const i of grid.indices((i) => grid.has(i, TileFlag.Walkable))) {
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    if (Math.hypot(c.x - spawn.x, c.z - spawn.z) < SPAWN_CLEARANCE) continue;
    if (obstacles.some((o) => Math.hypot(c.x - o.x, c.z - o.z) < o.r + 0.4)) continue;
    if (fog.catches({ ...c, y: heightAt(sim.world, c.x, c.z) })) return c;
  }
  throw new Error('no floor in the fog');
}

/** The rule's own fog runs on this fork; a mirror stepped with it holds the same clouds. */
const mirror = (sim: Simulation): Fog => new Fog(sim.world, sim.rng.fork(`rule:${ID}`).fork('fog'));

function advance(sim: Simulation, fog: Fog, ticks: number): void {
  for (let k = 0; k < ticks; k++) {
    sim.advance(1);
    fog.step();
  }
}

function firstCloud(sim: Simulation): Point {
  const c = clouds(sim)[0];
  if (!c) throw new Error('no cloud');
  return c;
}

describe('trukdis-09', () => {
  it('stepping into a cloud sends the elf straight back to the start, once the fog is out', () => {
    const sim = run();
    const fog = mirror(sim);
    const sent: string[] = [];
    sim.events.on('player:respawn', (e) => sent.push(e.reason));
    advance(sim, fog, RELEASE - 2);
    // Still being let out: harmless.
    const early = floorIn(sim, fog);
    sim.teleport(early.x, early.z);
    advance(sim, fog, 1);
    expect(sim.player.x).toBe(early.x);
    advance(sim, fog, 1);
    // Out: the first tick inside is enough.
    const c = floorIn(sim, fog);
    sim.teleport(c.x, c.z);
    sim.advance(1);
    expect(sim.player.x).toBe(sim.world.spawn.x);
    expect(sim.player.z).toBe(sim.world.spawn.z);
    sim.advance(1);
    expect(sent).toEqual(['hazard']);
  });

  it('just past the edge of a cloud nothing happens', () => {
    const sim = run();
    sim.advance(RELEASE);
    for (let i = 0; i < 600; i++) {
      // Keep the elf a hair outside the cloud as it drifts.
      const c = firstCloud(sim);
      const d = Math.hypot(c.x, c.z) || 1;
      const gap = CLOUD_RADIUS + CLOUD_SPEED * DT + 0.01;
      const x = c.x - (c.x / d) * gap;
      const z = c.z - (c.z / d) * gap;
      if (clouds(sim).some((o) => Math.hypot(x - o.x, z - o.z) <= CLOUD_RADIUS + 0.1)) continue;
      sim.teleport(x, z);
      sim.advance(1);
      expect(sim.player.x).toBe(x);
    }
  });

  it('clouds drift at most CLOUD_SPEED and never come near the start (4 globes × 30 seeds)', () => {
    for (const globe of [1, 2, 3, 4]) {
      for (let seed = 0; seed < 30; seed++) {
        const world = run(globe, seed).world;
        const fog = new Fog(world, createRng(seed));
        expect(fog.clouds, `globe ${globe} seed ${seed}`).toHaveLength(CLOUDS);
        const prev = fog.clouds.map((c) => ({ x: c.x, z: c.z }));
        let nearest = Infinity;
        let fastest = 0;
        for (let i = 0; i < 60 * 90; i++) {
          fog.step();
          fog.clouds.forEach((c, k) => {
            const p = prev[k] ?? c;
            fastest = Math.max(fastest, Math.hypot(c.x - p.x, c.z - p.z));
            nearest = Math.min(nearest, Math.hypot(c.x - world.spawn.x, c.z - world.spawn.z));
            p.x = c.x;
            p.z = c.z;
          });
        }
        expect(fastest).toBeLessThanOrEqual(CLOUD_SPEED * DT + 1e-9);
        expect(nearest, `globe ${globe} seed ${seed}`).toBeGreaterThanOrEqual(
          SPAWN_CLEARANCE - 1e-9,
        );
      }
    }
  });

  it('a cloud on the ledge above or below does not catch him, on his own storey it does', () => {
    let above = 0;
    for (let seed = 0; seed < 10; seed++) {
      const { world } = run(4, seed);
      const { grid } = world;
      const fog = new Fog(world, createRng(seed));
      for (let k = 0; k < 60 * 60; k++) {
        fog.step();
        if (k % 60 !== 0) continue;
        for (const c of fog.clouds) {
          const i = grid.worldToIndex(c.x, c.z);
          if (i < 0 || !grid.has(i, TileFlag.Walkable)) continue;
          const y = heightAt(world, c.x, c.z);
          if (Math.abs(y - c.y) < 0.01) expect(fog.catches({ x: c.x, z: c.z, y })).toBe(true);
          const alone = fog.clouds.every((o) => o === c || Math.hypot(o.x - c.x, o.z - c.z) > 4);
          if (!alone) continue;
          expect(fog.catches({ x: c.x, z: c.z, y: c.y + CAVE.step })).toBe(false);
          expect(fog.catches({ x: c.x, z: c.z, y: c.y - CAVE.step })).toBe(false);
          above++;
        }
      }
    }
    expect(above).toBeGreaterThan(50);
  });

  it('climbs smoothly where the ground steps', () => {
    const { world } = run(4);
    const fog = new Fog(world, createRng(3));
    for (let k = 0; k < 60 * 120; k++) {
      const before = fog.clouds.map((c) => c.y);
      fog.step();
      fog.clouds.forEach((c, j) => {
        expect(Math.abs(c.y - (before[j] ?? 0))).toBeLessThanOrEqual(CLIMB_SPEED * DT + 1e-9);
      });
    }
  });

  it('does not catch an elf in the air over it', () => {
    const sim = run();
    const fog = mirror(sim);
    advance(sim, fog, RELEASE);
    const c = floorIn(sim, fog);
    let sent = 0;
    sim.events.on('player:respawn', () => sent++);
    sim.teleport(c.x, c.z);
    expect(sim.hopTo(c.x, c.z)).toBe(true);
    sim.advance(5);
    expect(sent).toBe(0);
  });

  it('clears once the globe is solved', () => {
    const sim = run();
    sim.advance(RELEASE);
    const c = firstCloud(sim);
    sim.events.emit('globe:complete', {});
    sim.advance(1);
    expect(sim.zones.all(FOG_TAG)).toHaveLength(0);
    sim.teleport(c.x, c.z);
    const at = { x: sim.player.x, z: sim.player.z };
    sim.advance(1);
    expect({ x: sim.player.x, z: sim.player.z }).toEqual(at);
  });

  it("the rule's fog zones follow the clouds", () => {
    const sim = run();
    const before = clouds(sim);
    sim.advance(120);
    const after = clouds(sim);
    expect(after).toHaveLength(CLOUDS);
    after.forEach((c, k) => {
      const b = before[k];
      if (!b) throw new Error('cloud lost');
      expect(Math.hypot(c.x - b.x, c.z - b.z)).toBeGreaterThan(0);
    });
  });

  it('switching off removes the fog zones and the hook; nothing sends the elf back', () => {
    const sim = run();
    const hooks = sim.tickHookCount();
    sim.advance(RELEASE + 1);
    const c = firstCloud(sim);
    sim.rules.deactivate(ID);
    expect(sim.zones.all(FOG_TAG)).toHaveLength(0);
    expect(sim.tickHookCount()).toBe(hooks - 1);
    sim.teleport(c.x, c.z);
    sim.advance(5);
    expect(sim.player.x).toBe(c.x);
  });
});

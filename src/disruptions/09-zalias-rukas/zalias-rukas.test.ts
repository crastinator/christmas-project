import { describe, expect, it } from 'vitest';
import { DT } from '../../core/loop';
import { Simulation } from '../../sim/simulation';
import type { Point } from '../../world/types';
import { createRng } from '../../core/rng';
import {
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

function firstCloud(sim: Simulation): Point {
  const c = clouds(sim)[0];
  if (!c) throw new Error('no cloud');
  return c;
}

describe('trukdis-09', () => {
  it('stepping into a cloud sends the elf straight back to the start, once the fog is out', () => {
    const sim = run();
    const sent: string[] = [];
    sim.events.on('player:respawn', (e) => sent.push(e.reason));
    sim.advance(RELEASE - 2);
    // Still being let out: harmless.
    const early = firstCloud(sim);
    sim.teleport(early.x, early.z);
    sim.advance(1);
    expect(sim.player.x).toBe(early.x);
    sim.advance(1);
    // Out: the first tick inside is enough.
    const c = firstCloud(sim);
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

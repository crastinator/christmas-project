import { describe, expect, it } from 'vitest';
import type { RuleDef } from '../rules/rule';
import { createFlatWorld } from '../world/flatWorld';
import { HOP_HEIGHT, HOP_TIME, Simulation } from './simulation';

const HOP_TICKS = Math.round(HOP_TIME * 60);

function flat(): Simulation {
  const sim = new Simulation({ seed: 5, world: createFlatWorld(5) });
  sim.teleport(-2, 6);
  return sim;
}

describe('Simulation.hopTo', () => {
  it('jumps over an obstacle in HOP_TIME, peaking at HOP_HEIGHT, with the controls locked', () => {
    const sim = flat();
    sim.world.obstacles.push({ x: -1, z: 6, r: 0.5 });
    const hops: unknown[] = [];
    sim.events.on('player:hop', (e) => hops.push(e));
    expect(sim.hopTo(0, 6)).toBe(true);
    let peak = 0;
    for (let i = 0; i < HOP_TICKS - 1; i++) {
      sim.tick({ moveX: 0, moveZ: 1 });
      peak = Math.max(peak, sim.player.y);
      expect(sim.hop).not.toBeNull();
    }
    expect(peak).toBeCloseTo(HOP_HEIGHT, 2);
    sim.tick({ moveX: 0, moveZ: 1 });
    expect(sim.hop).toBeNull();
    expect(sim.player.x).toBe(0);
    expect(sim.player.z).toBe(6);
    expect(sim.player.y).toBe(0);
    expect(hops).toEqual([{ fromX: -2, fromZ: 6, x: 0, z: 6 }]);
    // Walking works again on the next tick.
    sim.tick({ moveX: 0, moveZ: 1 });
    expect(sim.player.z).toBeGreaterThan(6);
  });

  it('is refused mid-hop and while falling, and a teleport cancels it', () => {
    const sim = flat();
    expect(sim.hopTo(0, 6)).toBe(true);
    expect(sim.hopTo(2, 6)).toBe(false);
    sim.teleport(1, 1);
    expect(sim.hop).toBeNull();
    sim.fall = { tick: 0, fromY: 0 };
    expect(sim.hopTo(2, 6)).toBe(false);
    expect(sim.hopTo(Number.NaN, 0)).toBe(false);
  });

  it('offers no action mid-air', () => {
    const sim = flat();
    sim.interactions.add({
      id: 'thing',
      x: -1,
      z: 6,
      radius: 3,
      verb: 'act.pickup',
      enabled: () => true,
      act: () => {},
    });
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.focus?.id).toBe('thing');
    sim.hopTo(0, 6);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.focus).toBeNull();
  });

  it('reaches rules through the context, which also finds enabled actions nearby', () => {
    let ctxHop: ((x: number, z: number) => boolean) | undefined;
    let near: ((x: number, z: number, r: number) => boolean) | undefined;
    const rule: RuleDef = {
      id: 'hopper',
      kind: 'core',
      name: 'rules.trukdis01.name',
      description: 'rules.trukdis01.description',
      setup(ctx) {
        ctxHop = (x, z) => ctx.hop(x, z);
        near = (x, z, r) => ctx.actionNear(x, z, r);
      },
    };
    const sim = new Simulation({
      seed: 5,
      world: createFlatWorld(5),
      rules: [rule],
      activeRules: ['hopper'],
    });
    let on = true;
    sim.interactions.add({
      id: 'lamp',
      x: 3,
      z: 3,
      radius: 1,
      verb: 'act.pickup',
      enabled: () => on,
      act: () => {},
    });
    expect(near?.(3.5, 3, 0.6)).toBe(true);
    expect(near?.(4, 3, 0.6)).toBe(false);
    on = false;
    expect(near?.(3.5, 3, 0.6)).toBe(false);
    expect(ctxHop?.(1, 1)).toBe(true);
    expect(sim.hop).not.toBeNull();
  });
});

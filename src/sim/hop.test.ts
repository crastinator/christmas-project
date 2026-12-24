import { describe, expect, it } from 'vitest';
import type { RuleDef } from '../rules/rule';
import { createFlatWorld } from '../world/flatWorld';
import { TileFlag } from '../world/grid';
import { HOP_HEIGHT, HOP_TIME, MAX_HEARTS, PLAYER_RADIUS, Simulation } from './simulation';

const HOP_TICKS = Math.round(HOP_TIME * 60);

function flat(): Simulation {
  const sim = new Simulation({ seed: 5, world: createFlatWorld(5) });
  sim.teleport(-2, 6);
  return sim;
}

describe('Simulation.respawn', () => {
  it('after a fall puts him beside a thing that rose on the safe spot, not into it', () => {
    const sim = flat();
    sim.advance(1);
    const { x, z } = sim.lastSafe;
    const mound = { x: x + 0.1, z, r: 0.6 };
    sim.world.obstacles.push(mound);
    sim.respawn('fell');
    const at = { x: sim.player.x, z: sim.player.z };
    expect(Math.hypot(at.x - mound.x, at.z - mound.z)).toBeGreaterThanOrEqual(
      mound.r + PLAYER_RADIUS - 1e-6,
    );
    sim.advance(5);
    expect({ x: sim.player.x, z: sim.player.z }).toEqual(at);
  });
});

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

  it('is refused while he is pushed or held to the spot, so a hit is never jumped away', () => {
    const sim = flat();
    sim.knockback(4, 0);
    expect(sim.hopTo(0, 6)).toBe(false);
    expect(sim.player.pushX).toBe(4);
    sim.advance(60);
    const off = sim.stats.addModifier({
      id: 'test:stun',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: 0,
      source: 'test',
    });
    expect(sim.hopTo(0, 6)).toBe(false);
    off();
    expect(sim.hopTo(0, 6)).toBe(true);
  });

  it('nothing hits him in the air: no push waits for the landing, no heart is lost', () => {
    const sim = flat();
    sim.hopTo(0, 6);
    sim.advance(5);
    sim.knockback(0, 6);
    expect(sim.hurt()).toBe(false);
    sim.advance(HOP_TICKS + 30);
    expect(sim.player.x).toBe(0);
    expect(sim.player.z).toBe(6);
    expect(sim.hearts).toBe(MAX_HEARTS);
  });

  it('does not count as standing on the fragile ice under him', () => {
    const sim = flat();
    const tile = sim.world.grid.worldToIndex(-2, 6);
    sim.world.grid.setFlag(tile, TileFlag.Fragile, true);
    // One tick short of the crack, then up and away.
    sim.advance(47);
    expect(sim.hopTo(0, 6)).toBe(true);
    sim.advance(HOP_TICKS);
    expect(sim.fragile.stage(tile)).toBeNull();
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

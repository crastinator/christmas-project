import { describe, expect, it } from 'vitest';
import { DT } from '../core/loop';
import type { RuleDef } from '../rules/rule';
import { createFlatWorld } from '../world/flatWorld';
import { TileFlag } from '../world/grid';
import { PLAYER_RADIUS, Simulation, type InputFrame } from './simulation';

function scripted(tick: number): InputFrame {
  return { moveX: Math.sin(tick * 0.05), moveZ: Math.cos(tick * 0.031) };
}

describe('Simulation', () => {
  it('moves the player at base speed', () => {
    const sim = new Simulation({ seed: 5, world: createFlatWorld(5) });
    sim.teleport(-2, 6);
    sim.advance(30, { moveX: 1, moveZ: 0 });
    expect(sim.player.x).toBeCloseTo(-2 + 4 * 30 * DT, 9);
    expect(sim.player.speed).toBeCloseTo(4, 9);
  });

  it('keeps the player inside the globe and out of obstacles', () => {
    const sim = new Simulation({ seed: 9 });
    sim.advance(600, { moveX: 1, moveZ: 0.3 });
    expect(Math.hypot(sim.player.x, sim.player.z)).toBeLessThanOrEqual(sim.world.grid.radius);
    sim.teleport(0, 3);
    sim.advance(120, { moveX: 0, moveZ: -1 });
    expect(Math.hypot(sim.player.x, sim.player.z)).toBeGreaterThanOrEqual(0.9);
  });

  it('knocks the player back, decays the push and still respects obstacles and the rim', () => {
    const sim = new Simulation({ seed: 5, world: createFlatWorld(5) });
    sim.teleport(-2, 6);
    sim.knockback(6, 0);
    sim.advance(1);
    expect(sim.player.x).toBeCloseTo(-2 + 6 * DT, 9);
    sim.advance(60);
    expect(sim.player.pushX).toBe(0);
    const travelled = sim.player.x + 2;
    expect(travelled).toBeGreaterThan(0.5);
    expect(travelled).toBeLessThan(0.8);
    const still = sim.player.x;
    sim.advance(30);
    expect(sim.player.x).toBe(still);

    sim.teleport(0, 2);
    sim.knockback(0, -40);
    sim.advance(60);
    expect(Math.hypot(sim.player.x, sim.player.z)).toBeGreaterThanOrEqual(0.9 + 0.35 - 1e-9);
    sim.teleport(0, 9);
    sim.knockback(0, 500);
    sim.advance(60);
    expect(Math.hypot(sim.player.x, sim.player.z)).toBeLessThanOrEqual(sim.world.grid.radius);
    sim.knockback(Number.NaN, 1);
    sim.advance(1);
    expect(Number.isFinite(sim.player.x)).toBe(true);
  });

  it('clears the push on teleport', () => {
    const sim = new Simulation({ seed: 5 });
    sim.knockback(3, 3);
    sim.teleport(1, 1);
    sim.advance(5);
    expect(sim.player.x).toBe(1);
    expect(sim.player.z).toBe(1);
  });

  it('is deterministic for the same seed and input', () => {
    const run = (): number => {
      const sim = new Simulation({ seed: 77 });
      for (let i = 0; i < 2000; i++) sim.tick(scripted(i));
      return sim.stateHash();
    };
    expect(run()).toBe(run());
  });

  it('keeps only the newest curses up to the globe cap, never capping other rules', () => {
    const rule = (id: string, kind: RuleDef['kind']): RuleDef => ({
      id,
      kind,
      name: 'game.title',
      description: 'game.title',
      activation: { globes: [1, 2, 3, 4] },
      setup: () => undefined,
    });
    const rules = [
      rule('core-rule', 'core'),
      ...Array.from({ length: 7 }, (_, i) => rule(`trukdis-0${String(i + 1)}`, 'disruption')),
    ];
    const curses = (globeIndex: number): string[] =>
      new Simulation({ seed: 1, globeIndex, rules }).rules
        .activeIds()
        .filter((id) => id !== 'core-rule');
    expect(curses(1)).toEqual(['trukdis-05', 'trukdis-06', 'trukdis-07']);
    expect(curses(2)).toEqual(['trukdis-04', 'trukdis-05', 'trukdis-06', 'trukdis-07']);
    expect(curses(4)).toHaveLength(6);
    expect(curses(4)[0]).toBe('trukdis-02');
    expect(new Simulation({ seed: 1, globeIndex: 1, rules }).rules.isActive('core-rule')).toBe(
      true,
    );
  });

  it('activates rules picked for the globe and tears them down cleanly', () => {
    const rule: RuleDef = {
      id: 'test-rule',
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      activation: { globes: [2] },
      setup(ctx) {
        ctx.stats.addModifier({
          id: 'test:slow',
          stat: 'player.moveSpeed',
          phase: 'mul',
          op: 'mul',
          value: 0.25,
        });
        ctx.zones.add({ tags: ['x'], shape: { kind: 'circle', x: 0, z: 0, r: 1 } });
        ctx.onTick(() => undefined);
      },
    };
    const early = new Simulation({ seed: 1, globeIndex: 1, rules: [rule] });
    expect(early.rules.activeIds()).toEqual([]);

    const sim = new Simulation({ seed: 1, globeIndex: 2, rules: [rule] });
    expect(sim.rules.activeIds()).toEqual(['test-rule']);
    expect(sim.stats.get('player.moveSpeed')).toBe(1);
    sim.rules.deactivate('test-rule');
    expect(sim.stats.get('player.moveSpeed')).toBe(4);
    expect(sim.zones.all().length).toBe(0);
    expect(sim.tickHookCount()).toBe(0);
  });

  it('never leaves the elf inside a rock pinched against a cliff tile', () => {
    const world = createFlatWorld(5);
    world.obstacles = [{ x: 0, z: 0, r: 0.9 }];
    const cliff = world.grid.worldToIndex(2, 0);
    world.grid.setFlag(cliff, TileFlag.Walkable, false);
    const sim = new Simulation({ seed: 5, world, activeRules: [] });
    sim.teleport(1.25, 1.0);
    for (let i = 0; i < 90; i++) {
      sim.tick({ moveX: 0, moveZ: -1 });
      const d = Math.hypot(sim.player.x, sim.player.z);
      expect(d).toBeGreaterThanOrEqual(0.9 + PLAYER_RADIUS - 1e-6);
    }
  });
});

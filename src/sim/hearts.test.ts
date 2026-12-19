import { describe, expect, it } from 'vitest';
import { solveGoal, useAt } from '../debug/autoplay';
import { HURT_GRACE, MAX_HEARTS, Simulation } from './simulation';

describe('hearts', () => {
  it('a hit costs one heart; within the grace another hit is not counted', () => {
    const sim = new Simulation({ seed: 1, rules: [] });
    const hurt: number[] = [];
    sim.events.on('player:hurt', (e) => hurt.push(e.hearts));
    expect(sim.hearts).toBe(MAX_HEARTS);
    expect(sim.hurt()).toBe(true);
    expect(sim.hearts).toBe(MAX_HEARTS - 1);
    sim.advance(HURT_GRACE - 1);
    expect(sim.hurt()).toBe(false);
    expect(sim.hearts).toBe(MAX_HEARTS - 1);
    sim.advance(1);
    expect(sim.hurt()).toBe(true);
    sim.advance(1);
    expect(hurt).toEqual([2, 1]);
  });

  it('the last heart: he faints where he stands, wakes at the start with all hearts', () => {
    const sim = new Simulation({ seed: 1, rules: [] });
    const faints: { x: number; z: number }[] = [];
    const respawns: string[] = [];
    sim.events.on('player:faint', (e) => faints.push(e));
    sim.events.on('player:respawn', (e) => respawns.push(e.reason));
    const at = { x: sim.world.spawn.x + 3, z: sim.world.spawn.z };
    for (let k = 0; k < MAX_HEARTS; k++) {
      sim.teleport(at.x, at.z);
      sim.hurt();
      sim.advance(HURT_GRACE);
    }
    expect(faints).toEqual([at]);
    expect(respawns).toEqual(['fainted']);
    expect(sim.hearts).toBe(MAX_HEARTS);
    expect(
      Math.hypot(sim.player.x - sim.world.spawn.x, sim.player.z - sim.world.spawn.z),
    ).toBeLessThan(0.5);
  });

  it('a push from the blow that takes the last heart does not follow him home', () => {
    const sim = new Simulation({ seed: 1, rules: [] });
    const { spawn } = sim.world;
    sim.teleport(spawn.x + 3, spawn.z);
    sim.hearts = 1;
    sim.knockback(6, 0);
    sim.hurt();
    sim.advance(30);
    expect(Math.hypot(sim.player.x - spawn.x, sim.player.z - spawn.z)).toBeLessThan(0.01);
  });

  it('globe 1: fainting with a present drops it where he fell', () => {
    const sim = new Simulation({ seed: 8, globeIndex: 1, rules: [] });
    solveGoal(sim, 'lights');
    sim.advance(120);
    const deliver = sim.goals?.runtime('deliver');
    if (!deliver) throw new Error('no deliver goal');
    expect(useAt(sim, 'presents/present:0')).toBe(true);
    expect(deliver.carried()).toBe(0);
    const at = { x: sim.player.x, z: sim.player.z };
    for (let k = 0; k < MAX_HEARTS; k++) {
      sim.hurt();
      sim.advance(HURT_GRACE);
    }
    expect(deliver.carried()).toBeNull();
    expect(deliver.state.presents[0]).toMatchObject({ state: 'ground', x: at.x, z: at.z });
  });

  it('globe 3: fainting with a plank sends it back to the camp', () => {
    const sim = new Simulation({ seed: 5, globeIndex: 3, rules: [] });
    expect(useAt(sim, 'bridge/plank:0')).toBe(true);
    const lost: number[] = [];
    sim.events.on('plank:lost', (e) => lost.push(e.index));
    for (let k = 0; k < MAX_HEARTS; k++) {
      sim.hurt();
      sim.advance(HURT_GRACE);
    }
    expect(lost).toEqual([0]);
  });
});

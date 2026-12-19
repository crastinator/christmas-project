import { describe, expect, it } from 'vitest';
import { DISRUPTIONS } from '../disruptions';
import { Simulation } from '../sim/simulation';
import { curseCap } from './manager';

/** Regression net: every disruption at once, many seeds, scripted input. New rules join automatically. */
describe('all rules together', () => {
  const ids = DISRUPTIONS.map((d) => d.id);

  it('have unique ids, days and complete metadata', () => {
    expect(new Set(ids).size).toBe(ids.length);
    const days = DISRUPTIONS.map((d) => d.day);
    expect(new Set(days).size).toBe(days.length);
    for (const d of DISRUPTIONS) {
      expect(d.kind).toBe('disruption');
      expect(d.id).toBe(`trukdis-${String(d.day).padStart(2, '0')}`);
      expect(d.task).toBeDefined();
      expect(d.activation).toBeDefined();
    }
  });

  it('each globe picks no more curses than its cap, so none of them sleeps', () => {
    for (const globe of [1, 2, 3, 4]) {
      const picked = DISRUPTIONS.filter((d) => d.activation?.globes.includes(globe));
      expect(picked.length, `globe ${globe}`).toBeLessThanOrEqual(curseCap(globe));
    }
  });

  it('run together without errors and keep the elf in bounds', () => {
    for (let seed = 0; seed < 20; seed++) {
      const sim = new Simulation({ seed, rules: DISRUPTIONS, activeRules: ids });
      for (let i = 0; i < 3000; i++) {
        sim.tick({ moveX: Math.sin(i * 0.013 + seed), moveZ: Math.cos(i * 0.007 * (seed + 1)) });
        const p = sim.player;
        if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) throw new Error(`NaN at ${seed}/${i}`);
      }
      expect(Math.hypot(sim.player.x, sim.player.z)).toBeLessThanOrEqual(sim.world.grid.radius);
    }
  });

  it('tear down to the same baseline in any order', () => {
    const sim = new Simulation({ seed: 4, rules: DISRUPTIONS, activeRules: ids });
    const goalListeners = new Simulation({ seed: 4, rules: [] }).events.listenerCount();
    sim.advance(120, { moveX: 1, moveZ: 0.2 });
    for (const id of [...ids].reverse()) sim.rules.deactivate(id);
    expect(sim.zones.all().length).toBe(0);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.tickHookCount()).toBe(0);
    expect(sim.events.listenerCount()).toBe(goalListeners);
    expect(sim.hooks.tapCount()).toBe(0);
    expect(sim.scheduler.count()).toBe(0);
    expect(sim.inputTransforms.count()).toBe(0);
  });
});

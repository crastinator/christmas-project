import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { screenDim } from '../../render/screenDim';
import { Simulation } from '../../sim/simulation';
import { createFlatWorld } from '../../world/flatWorld';
import rule from '.';
import {
  AIM_MAX,
  AIM_MIN,
  CoalRain,
  DARK_DEPTH,
  DARK_RADIUS,
  DARK_TICKS,
  FADE_IN_TICKS,
  FIRST_VOLLEY_TICKS,
  FLIGHT_TICKS,
  HOLD_END_TICKS,
  darkness,
  refreshDark,
  type CoalLump,
} from './logic';

function visibility(sim: Simulation): number {
  return sim.stats.get('view.visibility');
}

/** A rain with one lump about to land at (x, z); the elf stands at the origin-relative spot. */
function rainWithLump(x: number, z: number): CoalRain {
  const rain = new CoalRain(createFlatWorld(3), createRng(3));
  const lump: CoalLump = { id: 1, fromX: 12, fromZ: 0, x, z, wait: 0, t: FLIGHT_TICKS - 1 };
  rain.lumps.push(lump);
  return rain;
}

describe('trukdis-03 Anglių lietus', () => {
  it('darkens for exactly 3.0 s: fast fade-in, hold, slow fade-out', () => {
    expect(darkness(-1)).toBe(0);
    expect(darkness(0)).toBeCloseTo(1 / FADE_IN_TICKS, 12);
    expect(darkness(FADE_IN_TICKS - 1)).toBe(1);
    expect(darkness(HOLD_END_TICKS - 1)).toBe(1);
    expect(darkness(HOLD_END_TICKS + 45)).toBeCloseTo(0.5, 12);
    expect(darkness(DARK_TICKS - 1)).toBeGreaterThan(0);
    expect(darkness(DARK_TICKS)).toBe(0);
    expect(DARK_TICKS).toBe(180);
  });

  it('shatters on landing and darkens the screen for 180 ticks when it lands near the elf', () => {
    const rain = rainWithLump(2, 0);
    const hits = rain.step(0, 0, 100);
    expect(hits).toEqual([{ id: 1, x: 2, z: 0, tick: 100, near: true }]);
    expect(rain.lumps).toHaveLength(0);
    let dark = 0;
    while (rain.level > 0) {
      dark++;
      rain.step(0, 0, 100 + dark);
      if (dark > 1000) throw new Error('never cleared');
    }
    // The impact tick itself plus 179 more.
    expect(dark).toBe(DARK_TICKS);
  });

  it('after calm() a lump landing next to the elf shatters without smoke', () => {
    const rain = rainWithLump(2, 0);
    rain.calm();
    expect(rain.step(0, 0, 100)).toEqual([{ id: 1, x: 2, z: 0, tick: 100, near: false }]);
    expect(rain.level).toBe(0);
  });

  it('after calm() the Grinch throws no more volleys', () => {
    const rain = new CoalRain(createFlatWorld(3), createRng(3));
    rain.calm();
    for (let t = 0; t < FIRST_VOLLEY_TICKS * 4; t++) rain.step(0, 0, t);
    expect(rain.lumps).toHaveLength(0);
    expect(rain.impacts).toHaveLength(0);
  });

  it('calms down when the globe is complete', () => {
    const darkest = (complete: boolean): number => {
      const sim = new Simulation({ seed: 5, rules: [rule], activeRules: [rule.id] });
      if (complete) sim.events.emit('globe:complete', {});
      let min = 1;
      for (let t = 0; t < FIRST_VOLLEY_TICKS + FLIGHT_TICKS * 3; t++) {
        sim.advance(1);
        min = Math.min(min, visibility(sim));
      }
      return min;
    };
    // Seed 5 darkens the screen in this window when the globe is still going.
    expect(darkest(false)).toBeLessThan(1);
    expect(darkest(true)).toBe(1);
  });

  it('does not darken for coal shattering farther than 6 m away', () => {
    const rain = rainWithLump(DARK_RADIUS + 0.01, 0);
    expect(rain.step(0, 0, 1)[0]?.near).toBe(false);
    expect(rain.level).toBe(0);
    const near = rainWithLump(DARK_RADIUS, 0);
    near.step(0, 0, 1);
    expect(near.level).toBeGreaterThan(0);
  });

  it('refreshes instead of stacking: never past full, never drops, extends the darkness', () => {
    for (let t = -1; t < DARK_TICKS + 2; t++) {
      const r = refreshDark(t);
      expect(darkness(r)).toBeGreaterThanOrEqual(darkness(t) - 1e-12);
      expect(darkness(r)).toBeLessThanOrEqual(1);
    }
    // A second hit at full darkness restarts the hold: 1.5 s + 1.5 s fade from that moment.
    expect(refreshDark(60)).toBe(FADE_IN_TICKS - 1);
    const rain = rainWithLump(1, 1);
    rain.step(0, 0, 0);
    for (let i = 0; i < 60; i++) rain.step(0, 0, i + 1);
    rain.lumps.push({ id: 2, fromX: 0, fromZ: 12, x: 1, z: -1, wait: 0, t: FLIGHT_TICKS - 1 });
    rain.step(0, 0, 61);
    expect(rain.level).toBe(1);
    let left = 0;
    while (rain.level > 0) {
      left++;
      rain.step(0, 0, 62 + left);
    }
    // Dark from the second hit's tick (clock at 14) through 179: 166 ticks.
    expect(left).toBe(DARK_TICKS - (FADE_IN_TICKS - 1));
  });

  it('never takes visibility to 0: the stat stays at 0.35 or more and the screen is never black', () => {
    const sim = new Simulation({ seed: 5, rules: [rule], activeRules: [rule.id] });
    let min = 1;
    for (let i = 0; i < 60 * 90; i++) {
      sim.tick({ moveX: Math.sin(i * 0.01), moveZ: Math.cos(i * 0.013) });
      min = Math.min(min, visibility(sim));
    }
    expect(min).toBeCloseTo(1 - DARK_DEPTH, 12);
    expect(min).toBeGreaterThan(0);
    expect(screenDim(min)).toBeLessThan(1);
  });

  it('throws the first volley at 6 s and its first lump lands 1.5–4 m from the elf', () => {
    for (let seed = 0; seed < 40; seed++) {
      const sim = new Simulation({ seed, rules: [rule], activeRules: [rule.id] });
      sim.advance(FIRST_VOLLEY_TICKS - 1);
      expect(visibility(sim)).toBe(1);
      // The elf stands still, so the first lump of the volley lands within 4 m and darkens.
      sim.advance(1 + FLIGHT_TICKS);
      expect(visibility(sim)).toBeLessThan(1);
    }
  });

  it('aims the first lump near the elf and lands only on open snow', () => {
    const world = createFlatWorld(8);
    for (let seed = 0; seed < 50; seed++) {
      const rain = new CoalRain(world, createRng(seed));
      rain.volley(world.spawn.x, world.spawn.z);
      const first = rain.lumps[0];
      expect(first).toBeDefined();
      if (!first) continue;
      const d = Math.hypot(first.x - world.spawn.x, first.z - world.spawn.z);
      expect(d).toBeGreaterThanOrEqual(AIM_MIN);
      expect(d).toBeLessThanOrEqual(AIM_MAX);
      for (const c of rain.lumps) expect(rain.canLand(c.x, c.z)).toBe(true);
    }
  });

  it('is deterministic per seed', () => {
    const run = (): number => {
      const sim = new Simulation({ seed: 21, rules: [rule], activeRules: [rule.id] });
      let sum = 0;
      for (let i = 0; i < 3000; i++) {
        sim.tick({ moveX: Math.sin(i * 0.02), moveZ: 0.4 });
        sum += visibility(sim) * i;
      }
      return sum;
    };
    expect(run()).toBe(run());
  });

  it('leaves nothing behind when switched off in the middle of the smoke', () => {
    const sim = new Simulation({ seed: 5, rules: [rule], activeRules: [rule.id] });
    sim.advance(FIRST_VOLLEY_TICKS + FLIGHT_TICKS + 5);
    expect(visibility(sim)).toBeLessThan(1);
    sim.rules.deactivate('trukdis-03');
    expect(visibility(sim)).toBe(1);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.tickHookCount()).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { canReach } from '../nav/reach';
import { BRIDGES, BRIDGES_RADIUS, fixedBridges, generateBridges, validateBridges } from './bridges';
import { bridgesReach } from './height';
import { worldHash } from './shared';
import { TileFlag } from './grid';
import { dropSide, edgeOpen, heightAt, RAIL_X, RAIL_Z } from './height';
import { themeForGlobe } from './themes';
import type { BridgeSites, Point, WorldData } from './types';

const SEEDS = Array.from({ length: 500 }, (_, i) => i * 37 + 11);

function sitesOf(w: WorldData): BridgeSites {
  if (!w.bridges) throw new Error('world has no bridges');
  return w.bridges;
}

const tileAt = (w: WorldData, p: Point): number => w.grid.worldToIndex(p.x, p.z);

describe('generateBridges', () => {
  it('builds globe 3', () => {
    expect(themeForGlobe(3)).toBe('bridges');
  });

  it('is deterministic per seed', () => {
    for (const seed of [0, 7, 12345]) {
      expect(worldHash(generateBridges({ seed }))).toBe(worldHash(generateBridges({ seed })));
    }
    // Same seed label on both, so only the layouts themselves can differ.
    expect(worldHash({ ...generateBridges({ seed: 3 }), seed: 0 })).not.toBe(
      worldHash({ ...generateBridges({ seed: 4 }), seed: 0 }),
    );
  });

  it('gives a valid world for 500 seeds without falling back', () => {
    let fallbacks = 0;
    for (const seed of SEEDS) {
      const w = generateBridges({ seed });
      if (w.fallback) fallbacks++;
      expect(w.theme).toBe('bridges');
      expect(w.grid.radius).toBe(BRIDGES_RADIUS);
      expect(validateBridges(w), `seed ${seed}`).toBe(true);
    }
    expect(fallbacks).toBe(0);
  }, 60_000);

  it('the fallback layout always validates', () => {
    const w = fixedBridges(99);
    expect(w.fallback).toBe(true);
    expect(w.seed).toBe(99);
    expect(validateBridges(w)).toBe(true);
    expect(worldHash(w)).toBe(worldHash(fixedBridges(99)));
  });

  it('5–7 pillars past the camp climb by ramps to three summits, 1 m a level', () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const w = generateBridges({ seed });
      const s = sitesOf(w);
      const rest = s.pillars.length - 1;
      expect(rest).toBeGreaterThanOrEqual(BRIDGES.pillars.min);
      expect(rest).toBeLessThanOrEqual(BRIDGES.pillars.max);
      const camp = s.pillars[0];
      expect(camp?.level).toBe(0);
      expect(camp?.top).toBe(0);
      expect(Math.max(...s.pillars.map((p) => p.top))).toBeGreaterThanOrEqual(2);
      for (const p of s.pillars) {
        expect(p.top).toBeLessThanOrEqual(3);
        expect(heightAt(w, p.safe.x, p.safe.z) % 1).toBe(0);
        if (p.ramp < 0) continue;
        expect(p.top).toBe(p.level + 1);
        // The ramp joins the two tiers: its ends match them, its sides are walls.
        const c = w.grid.pos(p.ramp);
        const sides = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const;
        const open = sides.filter(([dx, dz]) => edgeOpen(w, p.ramp, dx, dz));
        expect(open.length, `seed ${seed}`).toBe(2);
        const ends = open.map(([dx, dz]) => w.levels[w.grid.idx(c.x + dx, c.z + dz)]);
        expect(ends.sort()).toEqual([p.level, p.top]);
      }
      expect(s.beaconPillars).toHaveLength(3);
      expect(new Set(s.beaconPillars).size).toBe(3);
      s.beaconPillars.forEach((k, n) => {
        const p = s.pillars[k];
        const b = s.beacons[n];
        if (!p || !b) throw new Error('missing summit');
        expect(heightAt(w, b.x, b.z)).toBe(p.top * BRIDGES.step);
        expect(k).not.toBe(s.letterPillar);
        expect(k).toBeGreaterThanOrEqual(2);
      });
    }
  });

  it('the camp is the lowest plateau, its broken bridge has three gaps over the abyss', () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const w = generateBridges({ seed });
      const s = sitesOf(w);
      const camp = s.pillars[0];
      if (!camp) throw new Error('no camp');
      expect(tileAt(w, w.spawn)).toBe(tileAt(w, camp.safe));
      expect(s.gaps).toHaveLength(3);
      expect(w.laterFloor).toEqual(s.gaps);
      const broken = s.bridges[0];
      expect(broken?.from).toBe(0);
      expect(broken?.to).toBe(1);
      expect(broken?.tiles.slice(-3)).toEqual(s.gaps);
      for (const i of s.gaps) {
        expect(w.grid.has(i, TileFlag.Chasm)).toBe(true);
        expect(w.grid.has(i, TileFlag.Walkable)).toBe(false);
      }
      for (const p of s.planks) {
        expect(w.grid.has(tileAt(w, p), TileFlag.Walkable)).toBe(true);
        expect(p.x).toBeGreaterThan(camp.x0 - BRIDGES_RADIUS - 0.5);
        expect(p.x).toBeLessThan(camp.x1 - BRIDGES_RADIUS + 0.5);
        expect(p.z).toBeGreaterThan(camp.z0 - BRIDGES_RADIUS - 0.5);
        expect(p.z).toBeLessThan(camp.z1 - BRIDGES_RADIUS + 0.5);
      }
    }
  });

  it('before the bridge is mended only the camp is reachable; after it, everything', () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const w = generateBridges({ seed });
      const s = sitesOf(w);
      const before = bridgesReach(w, false);
      const after = bridgesReach(w, true);
      for (let k = 1; k < s.pillars.length; k++) {
        const p = s.pillars[k];
        if (!p) continue;
        expect(before[tileAt(w, p.safe)], `seed ${seed} pillar ${k}`).toBe(0);
        expect(after[tileAt(w, p.safe)], `seed ${seed} pillar ${k}`).toBe(1);
      }
      // Mending checks the gaps back afterwards: the world is not changed by validation.
      for (const i of s.gaps) expect(w.grid.has(i, TileFlag.Chasm)).toBe(true);
    }
  });

  it('bridges are one tile wide with rope rails; the way to the letter is fragile ice', () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const w = generateBridges({ seed });
      const s = sitesOf(w);
      const h = w.heights;
      if (!h) throw new Error('no heights');
      s.bridges.forEach((b, k) => {
        expect(b.tiles.length).toBeGreaterThanOrEqual(k === 0 ? 4 : BRIDGES.bridgeLength.min);
        for (const i of b.tiles) {
          expect(h.rails[i]).toBe(b.dirX !== 0 ? RAIL_X : RAIL_Z);
          expect(w.protectedTiles.has(i)).toBe(true);
          expect(w.grid.has(i, TileFlag.Fragile)).toBe(b.fragile);
        }
      });
      expect(s.bridges[0]?.fragile).toBe(false);
      // Walk the bridges from the letter back to pillar 1: every one is fragile.
      for (let k = s.letterPillar; k > 1; k = s.pillars[k]?.parent ?? 0) {
        expect(s.bridges.find((b) => b.to === k)?.fragile, `seed ${seed}`).toBe(true);
      }
    }
  });

  it('the letter is on the farthest pillar; shards and spots are reachable safe ground', () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const w = generateBridges({ seed });
      const s = sitesOf(w);
      const depth = Math.max(...s.pillars.map((p) => p.depth));
      expect(s.pillars[s.letterPillar]?.depth).toBe(depth);
      expect(tileAt(w, s.letter)).toBe(tileAt(w, s.pillars[s.letterPillar]?.safe ?? s.letter));
      expect(s.letterSpots.length).toBeGreaterThan(0);
      for (const p of [s.letter, ...s.letterSpots, s.bridgeShard, s.beamShard]) {
        const i = tileAt(w, p);
        expect(w.grid.has(i, TileFlag.Walkable)).toBe(true);
        expect(w.grid.has(i, TileFlag.Fragile)).toBe(false);
        expect(w.protectedTiles.has(i)).toBe(true);
      }
    }
  });

  it('protects every pillar tile at the edge of the abyss (no sign or drift by a drop)', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const w = generateBridges({ seed });
      const { grid } = w;
      for (const i of grid.indices((t) => grid.has(t, TileFlag.Walkable))) {
        const p = grid.pos(i);
        let edge = false;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const j = grid.idx(p.x + dx, p.z + dz);
            if (grid.has(j, TileFlag.Chasm)) edge = true;
          }
        }
        if (edge) expect(w.protectedTiles.has(i), `seed ${seed} tile ${i}`).toBe(true);
      }
    }
  });

  it('lists bridge entrances and ramps as chokepoints with the goals behind them', () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const w = generateBridges({ seed });
      const s = sitesOf(w);
      const bridges = w.chokepoints.filter((c) => c.kind === 'bridge');
      expect(bridges).toHaveLength(s.bridges.length);
      expect(bridges[0]?.guards).toContain('bridge');
      expect(bridges.some((c) => c.guards.includes('letter'))).toBe(true);
      expect(bridges.some((c) => c.guards.includes('beacons'))).toBe(true);
      // Closing a chokepoint that guards nothing leaves every goal reachable.
      for (const c of w.chokepoints) {
        expect(w.grid.has(c.tile, TileFlag.Walkable)).toBe(true);
        if (c.guards.length > 0) continue;
        const reach = bridgesReach(w, true, [...w.obstacles, { x: c.x, z: c.z, r: 0.5 }]);
        for (const b of s.beacons) expect(canReach(w.grid, reach, b, BRIDGES.reach)).toBe(true);
        expect(reach[tileAt(w, s.letter)], `seed ${seed}`).toBe(1);
      }
    }
  });

  it('ledges the elf may hop down are shortcuts only: reach is the same with and without them', () => {
    let hops = 0;
    for (const seed of SEEDS.slice(0, 150)) {
      const w = generateBridges({ seed });
      const h = w.heights;
      if (!h) throw new Error('no heights');
      hops += h.drops.reduce((n, d) => n + (d ? 1 : 0), 0);
      const withDrops = [bridgesReach(w, false), bridgesReach(w, true)];
      const saved = h.drops.slice();
      h.drops.fill(0);
      const without = [bridgesReach(w, false), bridgesReach(w, true)];
      h.drops.set(saved);
      expect(withDrops, `seed ${seed}`).toEqual(without);
      // Every hop: exactly one level down, flat on both sides, and never back up the same edge.
      h.drops.forEach((bits, a) => {
        const p = w.grid.pos(a);
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          if (!(bits & dropSide(dx, dz))) continue;
          const b = w.grid.idx(p.x + dx, p.z + dz);
          const ca = w.grid.tileCenter(p.x, p.z);
          const cb = w.grid.tileCenter(p.x + dx, p.z + dz);
          expect(heightAt(w, ca.x, ca.z) - heightAt(w, cb.x, cb.z)).toBeCloseTo(BRIDGES.step);
          expect(edgeOpen(w, a, dx, dz)).toBe(true);
          expect(edgeOpen(w, b, -dx, -dz)).toBe(false);
        }
      });
    }
    // Most worlds have some: a pillar's top tier over its lower one.
    expect(hops).toBeGreaterThan(150);
  });

  it('the campfire and its firewood stand well inside the camp, never at the cliff edge', () => {
    for (const seed of SEEDS) {
      const w = generateBridges({ seed });
      const { grid } = w;
      const camp = sitesOf(w).pillars[0];
      if (!camp) throw new Error('no camp');
      const level = heightAt(w, w.spawn.x, w.spawn.z);
      const solid = (x: number, z: number): boolean => {
        const i = grid.worldToIndex(x, z);
        return (
          i >= 0 &&
          grid.has(i, TileFlag.Walkable) &&
          !grid.has(i, TileFlag.Chasm) &&
          (w.heights?.rails[i] ?? 0) === 0 &&
          Math.abs(heightAt(w, x, z) - level) < 0.01
        );
      };
      const logs = w.props.find((p) => p.kind === 'logs');
      for (const p of [sitesOf(w).fire, ...(logs ? [logs] : [])]) {
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            expect(solid(p.x + dx, p.z + dz), `seed ${seed}`).toBe(true);
          }
        }
      }
      expect(Math.hypot(sitesOf(w).fire.x - w.spawn.x, sitesOf(w).fire.z - w.spawn.z)).toBeLessThan(
        2.4,
      );
    }
  });
});

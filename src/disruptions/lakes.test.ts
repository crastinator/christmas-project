import { describe, expect, it } from 'vitest';
import { breakBlock, collectShards, solveAll, waitForShake } from '../debug/autoplay';
import { Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';
import { DISRUPTIONS } from '.';

/** The curses of globe 1 also run in the lakes (docs/ISTORIJA.md, Užšalę ežerai). */
describe('curses in the frozen lakes', () => {
  it('#1, the blizzard (#8), the snowman guards (#12) and the penguins (#13) are active in globe 2; the icicles (#2) wait for the cave', () => {
    const sim = new Simulation({ seed: 5, globeIndex: 2, rules: DISRUPTIONS });
    expect(sim.world.theme).toBe('lakes');
    expect(sim.rules.activeIds()).toEqual(['trukdis-01', 'trukdis-08', 'trukdis-12', 'trukdis-13']);
  });

  it('drifts (#1) and signs (#4) are laid out on the lakes for many seeds', () => {
    for (let seed = 0; seed < 60; seed++) {
      const sim = new Simulation({
        seed,
        globeIndex: 2,
        rules: DISRUPTIONS,
        activeRules: ['trukdis-01', 'trukdis-04'],
      });
      expect(sim.zones.all('drift').length, `seed ${seed}`).toBeGreaterThanOrEqual(4);
      const signs = sim.zones.all('reversed-sign');
      expect(signs.length, `seed ${seed}`).toBe(3);
      // Signs and drifts never cover the spawn by the campfire.
      const spawn = sim.world.grid.worldToIndex(sim.world.spawn.x, sim.world.spawn.z);
      for (const z of [...signs, ...sim.zones.all('drift')]) {
        if (z.shape.kind === 'tiles') expect(z.shape.tiles).not.toContain(spawn);
      }
      // Some drifts lie on the paths along the shore.
      const tiles = sim.zones
        .all('drift')
        .flatMap((z) => (z.shape.kind === 'tiles' ? z.shape.tiles : []));
      const onRoad = tiles.filter((i) => sim.world.grid.has(i, TileFlag.Road)).length;
      expect(onRoad, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('leaves the last block breakable when its only slide destination is under a drift', () => {
    const sim = new Simulation({ seed: 0, globeIndex: 2, rules: DISRUPTIONS });
    const lakes = sim.world.lakes;
    const target = lakes?.blockSpots.find((p) => p.lake === 2 && p.x === -8 && p.z === 2);
    const block = lakes?.blocks[2];
    if (!lakes || !target || !block) throw new Error('missing slide fixture');
    const before = { x: block.x, z: block.z };
    lakes.blockSpots = [target];
    sim.zones.add({
      tags: ['drift', 'slow-movement'],
      shape: { kind: 'circle', x: target.x, z: target.z, r: 1.35 },
      source: 'test',
    });

    expect(breakBlock(sim, 0)).toBe(true);
    expect(breakBlock(sim, 1)).toBe(true);
    waitForShake(sim);
    expect(sim.shake.lastEvent).toBe('blocks-slide');
    expect(block).toMatchObject(before);
    expect(breakBlock(sim, 2)).toBe(true);
    collectShards(sim);
    expect(sim.goals?.entries.map((e) => e.status)).toEqual(['done', 'active', 'active']);
  });

  it('the lakes can be finished with every curse of the globe active', () => {
    for (let seed = 0; seed < 20; seed++) {
      const sim = new Simulation({ seed, globeIndex: 2, rules: DISRUPTIONS });
      solveAll(sim);
      expect(sim.goals?.complete, `seed ${seed}`).toBe(true);
    }
  }, 60_000);
});

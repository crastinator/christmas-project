import type { WorldData } from '../world/types';
import type { ZoneQuery } from '../zones/zones';

/**
 * How firmly another curse holds a tile: 0 free, 1 a snow drift lies there (#1: others avoid it
 * when they can), 2 a thing stands there (a reversed sign #4 or a key part #5: nothing else may).
 * A curse set up later keeps its things off claimed tiles, so a key never ends up in a sign or a
 * sign on top of a key, whatever the order.
 *
 * The first two globes keep their curses' exact layouts from before (golden hashes in
 * src/sim/height.test.ts): there only key parts claim tiles. From the bridges on, all do.
 */
export type Claim = 0 | 1 | 2;

export function claimOf(world: WorldData, zones: ZoneQuery, i: number, every = false): Claim {
  const p = world.grid.pos(i);
  const c = world.grid.tileCenter(p.x, p.z);
  if (zones.any(c.x, c.z, 'key-part')) return 2;
  if (!every && !world.heights) return 0;
  if (zones.any(c.x, c.z, 'reversed-sign')) return 2;
  return zones.any(c.x, c.z, 'drift') ? 1 : 0;
}

/** Candidates with the weakest claim there is: free tiles, else drifts, never another's thing. */
export function leastClaimed(tiles: readonly number[], claim: (i: number) => Claim): number[] {
  const free = tiles.filter((i) => claim(i) === 0);
  return free.length > 0 ? free : tiles.filter((i) => claim(i) === 1);
}

/**
 * Protected tiles (spawn, doorsteps, goal sites) with a one-tile border on the flat globes, where a
 * curse's thing would crowd the way in. The terraced globes already protect their whole goal paths,
 * cliff edges and narrow crossings: there only the tiles themselves are kept.
 */
export function nearProtected(world: WorldData): Set<number> {
  const { grid } = world;
  const out = new Set<number>();
  const margin = world.heights ? 0 : 1;
  for (const idx of world.protectedTiles) {
    const p = grid.pos(idx);
    for (let dz = -margin; dz <= margin; dz++) {
      for (let dx = -margin; dx <= margin; dx++) {
        if (grid.inGlobe(p.x + dx, p.z + dz)) out.add(grid.idx(p.x + dx, p.z + dz));
      }
    }
  }
  return out;
}

/** Near a spruce another curse already holds (#11's ice spell reaches 2.2 m): one spell per tree. */
export function treeTaken(zones: ZoneQuery, x: number, z: number): boolean {
  return zones.any(x, z, 'ice-spell');
}

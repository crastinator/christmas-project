import type { Rng } from '../../core/rng';
import { passableMask, reachable } from '../../nav/reach';
import { TileFlag } from '../../world/grid';
import { bridgesReach } from '../../world/height';
import type { Obstacle, Point, WorldData } from '../../world/types';
import { type Claim, leastClaimed, nearProtected } from '../claimed';

/** Every 4 s in the elf's hands the gift gets heavier: −8 % speed a step, down to 35 %. */
export const WEIGHT_EVERY = 4 * 60;
export const WEIGHT_STEP = 0.08;
export const SPEED_FLOOR = 0.35;
export const SLEIGH_RADIUS = 0.5;
export const DELIVER_REACH = SLEIGH_RADIUS + 0.9;
export const PICKUP_REACH = 1;
/** The sleigh stands at least this share of the farthest reachable distance from the start. */
const FAR_SHARE = 0.6;

export type GiftState = 'carried' | 'ground' | 'delivered';

/** The Grinch's gift: heavier the longer it is carried; put down, it keeps its weight. */
export class Gift {
  state: GiftState = 'carried';
  /** Where it lies when on the ground. */
  x = 0;
  z = 0;
  carriedTicks = 0;

  get steps(): number {
    return Math.floor(this.carriedTicks / WEIGHT_EVERY);
  }

  /** Speed factor for the elf carrying it. */
  get speed(): number {
    return Math.max(SPEED_FLOOR, 1 - WEIGHT_STEP * this.steps);
  }

  step(): void {
    if (this.state === 'carried') this.carriedTicks++;
  }

  putDown(at: Point): void {
    this.state = 'ground';
    this.x = at.x;
    this.z = at.z;
  }

  pickUp(): void {
    this.state = 'carried';
  }

  deliver(): void {
    this.state = 'delivered';
  }
}

/**
 * The sleigh waits far from the start, at the level's far end: on open ground (all eight neighbours
 * walkable, so it never narrows a way), off the kept tiles, reachable from the start once the
 * bridge is mended. Delivering it is not needed to finish the globe, so that wait never blocks.
 * `claim`: another curse's thing already there; it never stands on one, on a drift only if it must.
 */
export function placeSleigh(
  world: WorldData,
  rng: Rng,
  claim: (i: number) => Claim = () => 0,
): Obstacle | null {
  const { grid, spawn } = world;
  const kept = nearProtected(world);
  const reach = world.heights
    ? bridgesReach(world, true, world.obstacles)
    : reachable(grid, passableMask(grid, world.obstacles), spawn);
  const open = (x: number, z: number): boolean => {
    if (!grid.inGlobe(x, z)) return false;
    const i = grid.idx(x, z);
    return !!reach[i] && grid.has(i, TileFlag.Walkable) && !world.heights?.rails[i];
  };
  const dist = (c: Point) => Math.hypot(c.x - spawn.x, c.z - spawn.z);
  const farthest = Math.max(
    0,
    ...grid
      .indices((i) => !!reach[i])
      .map((i) => {
        const p = grid.pos(i);
        return dist(grid.tileCenter(p.x, p.z));
      }),
  );
  const spots = grid
    .indices((i) => !!reach[i] && !kept.has(i))
    .map((i) => grid.pos(i))
    .filter((p) => [-1, 0, 1].every((dz) => [-1, 0, 1].every((dx) => open(p.x + dx, p.z + dz))))
    .map((p) => grid.tileCenter(p.x, p.z))
    .filter((c) =>
      world.obstacles.every((o) => Math.hypot(o.x - c.x, o.z - c.z) >= o.r + SLEIGH_RADIUS + 0.3),
    )
    .sort((a, b) => dist(b) - dist(a));
  const free = (list: readonly Point[]): Point[] => {
    const tiles = new Set(
      leastClaimed(
        list.map((c) => grid.worldToIndex(c.x, c.z)),
        claim,
      ),
    );
    return list.filter((c) => tiles.has(grid.worldToIndex(c.x, c.z)));
  };
  const far = free(spots.filter((c) => dist(c) >= FAR_SHARE * farthest));
  const at = far.length > 0 ? rng.pick(far) : free(spots)[0];
  if (!at) return null;
  return { x: at.x, z: at.z, r: SLEIGH_RADIUS };
}

import type { Rng } from '../../core/rng';
import { EDGE_MARGIN, PLAYER_RADIUS } from '../../sim/simulation';
import type { WorldData } from '../../world/flatWorld';
import { TileFlag } from '../../world/grid';

export const SIGN_COUNT = 3;
export const REVERSE_TICKS = 5 * 60;
/** After the swap ends, signs are dead for a while so the elf is never stuck reversed. */
export const COOLDOWN_TICKS = 3 * 60;
/** Signs stay away from the spawn so the globe doesn't start reversed. */
export const SPAWN_CLEARANCE = 4;
export const ROAD_BIAS = 0.75;

export interface Sign {
  x: number;
  z: number;
  tile: number;
}

/** Up to SIGN_COUNT signs on walkable tiles, never on or beside protected tiles, mostly on roads. */
export function placeSigns(world: WorldData, rng: Rng, count = SIGN_COUNT): Sign[] {
  const { grid } = world;
  const near = new Set<number>();
  for (const idx of world.protectedTiles) {
    const p = grid.pos(idx);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (grid.inGlobe(p.x + dx, p.z + dz)) near.add(grid.idx(p.x + dx, p.z + dz));
      }
    }
  }
  const allowed = (i: number): boolean => {
    if (!grid.has(i, TileFlag.Walkable) || near.has(i)) return false;
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    if (Math.hypot(c.x - world.spawn.x, c.z - world.spawn.z) < SPAWN_CLEARANCE) return false;
    if (!reachable(c.x, c.z, grid.radius - EDGE_MARGIN)) return false;
    return !world.obstacles.some((o) => Math.hypot(c.x - o.x, c.z - o.z) < o.r + PLAYER_RADIUS);
  };
  const signs: Sign[] = [];
  const taken = (i: number): boolean => {
    const p = grid.pos(i);
    return signs.some((s) => {
      const q = grid.pos(s.tile);
      return Math.abs(q.x - p.x) <= 2 && Math.abs(q.z - p.z) <= 2;
    });
  };
  const roads = grid.indices((i) => allowed(i) && grid.has(i, TileFlag.Road));
  const anywhere = grid.indices(allowed);
  for (let k = 0; k < count; k++) {
    const freeRoads = roads.filter((i) => !taken(i));
    const free = anywhere.filter((i) => !taken(i));
    if (free.length === 0) break;
    const tile =
      freeRoads.length > 0 && rng.chance(ROAD_BIAS) ? rng.pick(freeRoads) : rng.pick(free);
    const p = grid.pos(tile);
    const c = grid.tileCenter(p.x, p.z);
    signs.push({ x: c.x, z: c.z, tile });
  }
  return signs;
}

/**
 * Whether some point of the tile centred at (cx, cz) lies inside the elf's movement limit. A tile
 * covers [c - 0.5, c + 0.5) per axis, so its nearest edge only counts when strictly inside.
 */
export function reachable(cx: number, cz: number, limit: number): boolean {
  const near = (c: number): number => Math.max(0, Math.abs(c) - 0.5);
  return Math.hypot(near(cx), near(cz)) < limit;
}

/**
 * The swap starts when the elf steps onto a sign (not while standing on it). Stepping onto a sign
 * while swapped restarts the full time instead of adding to it.
 */
export class SignSwap {
  /** Swapped ticks still to come. */
  left = 0;
  cooldown = 0;
  /** Sign the elf last set off, for the view. */
  lastSign = -1;
  touches = 0;
  private onSign = -1;

  get reversed(): boolean {
    return this.left > 0;
  }

  /** Called once per tick after the elf moved; `sign` is the sign underfoot or -1. */
  step(sign: number): void {
    const entered = sign >= 0 && sign !== this.onSign;
    this.onSign = sign;
    if (entered && this.cooldown === 0) {
      this.left = REVERSE_TICKS;
      this.lastSign = sign;
      this.touches++;
      return;
    }
    if (this.left > 0) {
      this.left--;
      if (this.left === 0) this.cooldown = COOLDOWN_TICKS;
    } else if (this.cooldown > 0) {
      this.cooldown--;
    }
  }
}

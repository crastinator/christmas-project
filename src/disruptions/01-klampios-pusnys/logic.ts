import type { Rng } from '../../core/rng';
import { PLAYER_RADIUS } from '../../sim/simulation';
import type { WorldData } from '../../world/flatWorld';
import { TileFlag } from '../../world/grid';

export const DRIFT_FACTOR = 0.5;
export const EASE_TICKS = 9;
export const ROAD_BIAS = 0.7;
const STEP = (1 - DRIFT_FACTOR) / EASE_TICKS;

/** Moves the speed factor one tick towards its target and lands exactly on it. */
export function stepFactor(current: number, target: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= STEP + 1e-9) return target;
  return current + Math.sign(diff) * STEP;
}

/** Tiles where a drift may never lie: protected tiles, their neighbours, and tiles the elf can't stand on. */
export function forbiddenTiles(world: WorldData): Set<number> {
  const { grid } = world;
  const out = new Set<number>();
  for (const idx of world.protectedTiles) {
    const p = grid.pos(idx);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (grid.inGlobe(p.x + dx, p.z + dz)) out.add(grid.idx(p.x + dx, p.z + dz));
      }
    }
  }
  for (const idx of grid.indices()) {
    const p = grid.pos(idx);
    const c = grid.tileCenter(p.x, p.z);
    if (world.obstacles.some((o) => Math.hypot(c.x - o.x, c.z - o.z) < o.r + PLAYER_RADIUS))
      out.add(idx);
  }
  return out;
}

/** Each drift is a blob of tiles around a seed tile, seeded on roads with probability ROAD_BIAS. */
export function generateDrifts(world: WorldData, rng: Rng, count: number): number[][] {
  const { grid } = world;
  const forbidden = forbiddenTiles(world);
  const allowed = (i: number): boolean => grid.has(i, TileFlag.Walkable) && !forbidden.has(i);
  const roads = grid.indices((i) => allowed(i) && grid.has(i, TileFlag.Road));
  const anywhere = grid.indices(allowed);
  if (anywhere.length === 0) return [];

  const drifts: number[][] = [];
  for (let k = 0; k < count; k++) {
    const seedIdx =
      roads.length > 0 && rng.chance(ROAD_BIAS) ? rng.pick(roads) : rng.pick(anywhere);
    const s = grid.pos(seedIdx);
    const r = rng.range(1, 2.2);
    const reach = Math.ceil(r);
    const tiles: number[] = [];
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (dx * dx + dz * dz > r * r) continue;
        const x = s.x + dx;
        const z = s.z + dz;
        if (!grid.inGlobe(x, z)) continue;
        const i = grid.idx(x, z);
        if (allowed(i)) tiles.push(i);
      }
    }
    drifts.push(tiles);
  }
  return drifts;
}

export const STRIDE = 0.4;
export const FOOT_OFFSET = 0.09;
/** Farther than this between two samples is a teleport, not a step. */
const MAX_STEP = STRIDE * 3;

export interface Footprint {
  x: number;
  z: number;
  /** Heading in radians, same convention as the player's facing (atan2(dx, dz)). */
  angle: number;
}

/** Drops a print every STRIDE metres walked inside a drift (path length), alternating feet. */
export class FootprintTrail {
  private lastX = 0;
  private lastZ = 0;
  private walked = 0;
  private tracking = false;
  private left = true;

  update(x: number, z: number, inDrift: boolean): Footprint | null {
    if (!inDrift) {
      this.tracking = false;
      return null;
    }
    const dx = x - this.lastX;
    const dz = z - this.lastZ;
    const d = Math.hypot(dx, dz);
    this.lastX = x;
    this.lastZ = z;
    if (!this.tracking || d > MAX_STEP) {
      this.tracking = true;
      this.walked = 0;
      return null;
    }
    if (d === 0) return null;
    this.walked += d;
    if (this.walked < STRIDE) return null;
    this.walked %= STRIDE;
    const side = this.left ? FOOT_OFFSET : -FOOT_OFFSET;
    this.left = !this.left;
    return { x: x + (dz / d) * side, z: z - (dx / d) * side, angle: Math.atan2(dx, dz) };
  }
}

export const MOUND_RADIUS = 0.72;
export const MOUND_Y = -0.02;

/** Vertical scale of the mound on a drift tile; deterministic per tile, purely cosmetic. */
export function moundScaleY(idx: number): number {
  return 0.3 + tileNoise(idx) * 0.15;
}

export function tileNoise(idx: number): number {
  return ((idx * 2654435761) >>> 0) / 4294967296;
}

/** Height of the drawn snow surface at (x, z): the highest mound covering that point, else 0. */
export function moundHeight(
  world: WorldData,
  driftTiles: ReadonlySet<number>,
  x: number,
  z: number,
): number {
  const { grid } = world;
  const centre = grid.worldToIndex(x, z);
  if (centre < 0) return 0;
  const p = grid.pos(centre);
  let h = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = p.x + dx;
      const tz = p.z + dz;
      if (!grid.inGlobe(tx, tz)) continue;
      const i = grid.idx(tx, tz);
      if (!driftTiles.has(i)) continue;
      const c = grid.tileCenter(tx, tz);
      const d2 = ((x - c.x) ** 2 + (z - c.z) ** 2) / (MOUND_RADIUS * MOUND_RADIUS);
      if (d2 >= 1) continue;
      h = Math.max(h, moundScaleY(i) * MOUND_RADIUS * Math.sqrt(1 - d2) + MOUND_Y);
    }
  }
  return h;
}

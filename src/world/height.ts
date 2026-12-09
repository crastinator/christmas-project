import { passableMask, reachable } from '../nav/reach';
import { TileFlag } from './grid';
import type { Obstacle, WorldData } from './types';

/**
 * Walkable height of a world whose terraces the elf can stand on (globe 3, docs/PLAN.md §3.8).
 * The simulation stays 2D (x, z): a tile is a flat top or a ramp, and the elf may only cross a
 * tile edge where both sides are at the same height there. A 1 m cliff is a wall from below; from
 * above the elf may hop down where the generator marked a drop (`drops`): only where the ground
 * below leads back up again. A chasm tile is a hole the elf falls into.
 */
export interface HeightMap {
  /** Metres per terrace level. */
  step: number;
  /**
   * Height (metres) of each tile's four corners, four values per tile index in the order
   * (−x −z), (+x −z), (−x +z), (+x +z). A flat tile has four equal corners; a ramp rises along x
   * or z. Corners are per tile, not shared, so neighbouring tiles can differ (a cliff).
   */
  corners: Float32Array;
  /**
   * Rope rails per tile index: 0 none, 1 = a bridge along x (its ±z sides are closed), 2 = along
   * z (its ±x sides are closed). The elf can walk off the open ends only.
   */
  rails: Uint8Array;
  /**
   * Sides of each tile the elf may hop down from onto the terrace one level below: a bit per side,
   * DROP_LEFT (−x), DROP_RIGHT (+x), DROP_BACK (−z), DROP_FRONT (+z). One way: never back up.
   */
  drops: Uint8Array;
  /** Depth of the abyss floor below the lowest terrace, metres (positive). */
  abyss: number;
}

export const RAIL_X = 1;
export const RAIL_Z = 2;
const DROP_LEFT = 1;
const DROP_RIGHT = 2;
export const DROP_BACK = 4;
const DROP_FRONT = 8;

/** The drop bit of the side (dx, dz) of a tile. */
export function dropSide(dx: number, dz: number): number {
  if (dx === -1) return DROP_LEFT;
  if (dx === 1) return DROP_RIGHT;
  return dz === -1 ? DROP_BACK : DROP_FRONT;
}
/** Corner heights closer than this count as one edge. */
const SAME = 0.05;

/** Corner index pairs of the shared edge: [this tile's, the neighbour's] for a step (dx, dz). */
function edgeCorners(dx: number, dz: number): readonly [number, number, number, number] {
  if (dx === 1) return [1, 3, 0, 2];
  if (dx === -1) return [0, 2, 1, 3];
  if (dz === 1) return [2, 3, 0, 1];
  return [0, 1, 2, 3];
}

/** Whether the tile is a hole in the ground (the abyss between the pillars). */
export function isChasm(world: WorldData, idx: number): boolean {
  return idx >= 0 && world.grid.has(idx, TileFlag.Chasm);
}

/**
 * Whether the elf may step from tile `a` to its neighbour (dx, dz) (one of the four sides).
 * Without a height map only walkable floor counts (the flat globes). With one: a chasm can always
 * be stepped into (he falls) unless a rope rail closes that side; other tiles need the same height
 * on both sides of the edge.
 */
export function edgeOpen(world: WorldData, a: number, dx: number, dz: number): boolean {
  const { grid } = world;
  const p = grid.pos(a);
  const x = p.x + dx;
  const z = p.z + dz;
  if (!grid.inGlobe(x, z)) return false;
  const b = grid.idx(x, z);
  const h = world.heights;
  if (!h) return grid.has(b, TileFlag.Walkable);
  const across = (i: number): boolean => {
    const r = h.rails[i] ?? 0;
    return (r === RAIL_X && dz !== 0) || (r === RAIL_Z && dx !== 0);
  };
  if (across(a) || across(b)) return false;
  if (grid.has(b, TileFlag.Chasm)) return true;
  if (!grid.has(b, TileFlag.Walkable)) return false;
  // Out of a hole any way is fine: the elf is falling already.
  if (grid.has(a, TileFlag.Chasm)) return true;
  const [a0, a1, b0, b1] = edgeCorners(dx, dz);
  const c = h.corners;
  const level =
    Math.abs((c[a * 4 + a0] ?? 0) - (c[b * 4 + b0] ?? 0)) < SAME &&
    Math.abs((c[a * 4 + a1] ?? 0) - (c[b * 4 + b1] ?? 0)) < SAME;
  // A marked ledge: down only (the tile below has no such bit towards this one).
  return level || ((h.drops[a] ?? 0) & dropSide(dx, dz)) !== 0;
}

/**
 * Whether tile `b` (within one tile of `a`, diagonals included) is open ground as seen from `a`:
 * the same tile, an open side, or a diagonal reachable around both corners.
 */
export function openFrom(world: WorldData, a: number, b: number): boolean {
  if (a === b) return true;
  const { grid } = world;
  const pa = grid.pos(a);
  const pb = grid.pos(b);
  const dx = pb.x - pa.x;
  const dz = pb.z - pa.z;
  if (Math.abs(dx) > 1 || Math.abs(dz) > 1) return false;
  if (dx === 0 || dz === 0) return edgeOpen(world, a, dx, dz);
  const ax = grid.idx(pa.x + dx, pa.z);
  const az = grid.idx(pa.x, pa.z + dz);
  return (
    edgeOpen(world, a, dx, 0) &&
    edgeOpen(world, a, 0, dz) &&
    edgeOpen(world, ax, 0, dz) &&
    edgeOpen(world, az, dx, 0)
  );
}

/** Height of the ground at a world point: bilinear over its tile's corners; 0 on flat globes. */
export function heightAt(world: WorldData, x: number, z: number): number {
  const h = world.heights;
  if (!h) return 0;
  const { grid } = world;
  const t = grid.worldToTile(x, z);
  if (!t) return 0;
  const i = grid.idx(t.x, t.z);
  if (grid.has(i, TileFlag.Chasm)) return -h.abyss;
  const c = grid.tileCenter(t.x, t.z);
  const fx = Math.min(1, Math.max(0, x - c.x + 0.5));
  const fz = Math.min(1, Math.max(0, z - c.z + 0.5));
  const k = h.corners;
  const h0 = (k[i * 4] ?? 0) * (1 - fx) + (k[i * 4 + 1] ?? 0) * fx;
  const h1 = (k[i * 4 + 2] ?? 0) * (1 - fx) + (k[i * 4 + 3] ?? 0) * fx;
  return h0 * (1 - fz) + h1 * fz;
}

/** Sets all four corners of a tile to one height (a flat top). */
export function setFlat(h: HeightMap, idx: number, y: number): void {
  h.corners.fill(y, idx * 4, idx * 4 + 4);
}

/** Makes a ramp tile rising by `rise` metres from `y` towards (dx, dz). */
export function setRamp(
  h: HeightMap,
  idx: number,
  y: number,
  rise: number,
  dx: number,
  dz: number,
) {
  const hi = y + rise;
  const c: [number, number, number, number] =
    dx === 1
      ? [y, hi, y, hi]
      : dx === -1
        ? [hi, y, hi, y]
        : dz === 1
          ? [y, y, hi, hi]
          : [hi, hi, y, y];
  h.corners.set(c, idx * 4);
}

export function emptyHeightMap(tiles: number, step: number, abyss: number): HeightMap {
  return {
    step,
    corners: new Float32Array(tiles * 4),
    rails: new Uint8Array(tiles),
    drops: new Uint8Array(tiles),
    abyss,
  };
}

/** Steps the elf can take on the terraces: open edges, never into the abyss. */
export function heightStep(world: WorldData): (from: number, dx: number, dz: number) => boolean {
  const { grid } = world;
  return (from, dx, dz) => {
    const p = grid.pos(from);
    const j = grid.idx(p.x + dx, p.z + dz);
    return !grid.has(j, TileFlag.Chasm) && edgeOpen(world, from, dx, dz);
  };
}

/**
 * Reachable tiles from the spawn with walkable height. `mended`: as if the broken bridge's gaps
 * were floor already (the planks laid).
 */
export function bridgesReach(
  world: WorldData,
  mended: boolean,
  obstacles: readonly Obstacle[] = world.obstacles,
): Uint8Array {
  const { grid } = world;
  const later = mended ? world.laterFloor.map((i) => [i, grid.flags[i] ?? 0] as const) : [];
  for (const [i] of later) {
    grid.setFlag(i, TileFlag.Chasm, false);
    grid.setFlag(i, TileFlag.Walkable, true);
  }
  try {
    return reachable(grid, passableMask(grid, obstacles), world.spawn, heightStep(world));
  } finally {
    for (const [i, flags] of later) grid.flags[i] = flags;
  }
}

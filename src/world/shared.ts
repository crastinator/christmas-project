import { hash32 } from '../core/rng';
import { TileFlag, type TileGrid } from './grid';
import type { Chokepoint, Obstacle, Point, PropSpawn, TreeSpawn, WorldData } from './types';

/** Seeds tried (seed, seed + 1, …) before a generator falls back to its fixed layout. */
export const MAX_ATTEMPTS = 20;

/** A seed that cannot make a valid layout; the next seed is tried. */
export class GenError extends Error {}

/**
 * Builds from seed, seed + 1, … until one attempt returns a world. A GenError or a rule hook
 * that throws only skips that seed (its half-edited draft is dropped); null when all failed.
 */
export function firstValid(
  seed: number,
  label: string,
  attempt: (seed: number) => WorldData | null,
): WorldData | null {
  for (let k = 0; k < MAX_ATTEMPTS; k++) {
    try {
      const world = attempt((seed + k) >>> 0);
      if (world) return world;
    } catch (err) {
      if (!(err instanceof GenError)) console.error(`${label} generation failed`, err);
    }
  }
  return null;
}

/** The parts of a draft that decoration (floor firs, stumps and their props) lives in. */
export interface DecorDraft {
  obstacles: Obstacle[];
  trees: TreeSpawn[];
  props: PropSpawn[];
  /** Obstacles that are only decoration: dropped if they block the way. */
  decor: Set<Obstacle>;
}

/** Removes decorative obstacles (and their trees and props); returns whether any were removed. */
export function clearDecor(d: DecorDraft): boolean {
  if (d.decor.size === 0) return false;
  d.obstacles = d.obstacles.filter((o) => !d.decor.has(o));
  const at = (p: Point): boolean => [...d.decor].some((o) => o.x === p.x && o.z === p.z);
  d.trees = d.trees.filter((t) => !at(t));
  d.props = d.props.filter((p) => !at(p));
  d.decor.clear();
  return true;
}

/** Valid as built, or valid once the decoration is cleared away. */
export function validOrCleared<D extends DecorDraft>(d: D, validate: (d: D) => boolean): boolean {
  return validate(d) || (clearDecor(d) && validate(d));
}

/** A one-point chokepoint whose way through leads from `at` towards `toward`. */
export function chokepointToward(
  grid: TileGrid,
  kind: Chokepoint['kind'],
  at: Point,
  toward: Point,
  guards: readonly string[],
): Chokepoint {
  const dx = toward.x - at.x;
  const dz = toward.z - at.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    kind,
    x: at.x,
    z: at.z,
    tile: grid.worldToIndex(at.x, at.z),
    dirX: dx / len,
    dirZ: dz / len,
    guards,
  };
}

export function angleGap(a: number, b: number): number {
  const d = Math.abs(((a - b) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.min(d, Math.PI * 2 - d);
}

/** Lowers tiles until neighbouring terraces differ by at most one level. */
export function relax(grid: TileGrid, levels: Uint8Array): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const i of grid.indices()) {
      const p = grid.pos(i);
      let min = 255;
      for (const [dx, dz] of NEIGHBOURS) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        min = Math.min(min, levels[grid.idx(p.x + dx, p.z + dz)] ?? 0);
      }
      if ((levels[i] ?? 0) > min + 1) {
        levels[i] = min + 1;
        changed = true;
      }
    }
  }
}

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Dijkstra over tiles: the floor costs 1, cutting through a plateau 8 per level (+ extraCost). */
export function cheapestPath(
  grid: TileGrid,
  levels: Uint8Array,
  from: Point,
  to: Point,
  extraCost: (idx: number) => number = () => 0,
): number[] {
  const start = grid.worldToIndex(from.x, from.z);
  const goal = grid.worldToIndex(to.x, to.z);
  if (start < 0 || goal < 0) throw new GenError('road end outside the globe');
  const dist = new Float64Array(grid.flags.length).fill(Infinity);
  const prev = new Int32Array(grid.flags.length).fill(-1);
  const done = new Uint8Array(grid.flags.length);
  dist[start] = 0;
  for (;;) {
    let cur = -1;
    let best = Infinity;
    for (const i of grid.indices()) {
      if (!done[i] && (dist[i] ?? Infinity) < best) {
        best = dist[i] ?? Infinity;
        cur = i;
      }
    }
    if (cur < 0) throw new GenError('no road');
    if (cur === goal) break;
    done[cur] = 1;
    const p = grid.pos(cur);
    for (const [dx, dz] of NEIGHBOURS) {
      if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
      const j = grid.idx(p.x + dx, p.z + dz);
      const cost = 1 + (levels[j] ?? 0) * 8 + extraCost(j);
      if (best + cost < (dist[j] ?? Infinity)) {
        dist[j] = best + cost;
        prev[j] = cur;
      }
    }
  }
  const path: number[] = [];
  for (let i = goal; i >= 0; i = prev[i] ?? -1) path.push(i);
  return path;
}

export function nearRoad(grid: TileGrid, x: number, z: number, gap: number): boolean {
  const t = grid.worldToTile(x, z);
  if (!t) return false;
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (!grid.inGlobe(t.x + dx, t.z + dz)) continue;
      const i = grid.idx(t.x + dx, t.z + dz);
      if (!grid.has(i, TileFlag.Road)) continue;
      const c = grid.tileCenter(t.x + dx, t.z + dz);
      if (Math.abs(c.x - x) < 0.5 + gap && Math.abs(c.z - z) < 0.5 + gap) return true;
    }
  }
  return false;
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Stable per-seed identity of a generated world, for determinism tests. */
export function worldHash(w: WorldData): number {
  const parts: number[] = [w.seed, w.fallback ? 1 : 0];
  w.levels.forEach((l) => parts.push(l));
  w.grid.flags.forEach((f) => parts.push(f));
  for (const o of w.obstacles) parts.push(o.x, o.z, o.r);
  for (const t of w.trees) parts.push(t.x, t.z, t.variant, t.scale);
  for (const p of w.props) parts.push(p.x, p.z, p.rotY);
  if (w.sites) for (const p of w.sites.presentSpots) parts.push(p.x, p.z);
  if (w.lakes) {
    for (const b of w.lakes.blocks) parts.push(b.x, b.z);
    for (const p of w.lakes.star.points) parts.push(p.x, p.z);
    parts.push(w.lakes.letter.x, w.lakes.letter.z, w.lakes.shelter.rotY);
  }
  if (w.bridges) {
    for (const p of w.bridges.pillars) parts.push(p.x0, p.z0, p.x1, p.z1, p.level, p.top, p.ramp);
    for (const b of w.bridges.bridges) parts.push(b.from, b.to, b.fragile ? 1 : 0, ...b.tiles);
    for (const p of [...w.bridges.planks, ...w.bridges.beacons, w.bridges.letter]) {
      parts.push(p.x, p.z);
    }
  }
  if (w.cave) {
    const c = w.cave;
    for (const p of [...c.items, ...c.straws, c.lantern, c.fire, c.table, c.spruce]) {
      parts.push(p.x, p.z);
    }
    parts.push(...c.ramps, ...c.curtain);
    for (const o of w.overhangs) parts.push(o.x, o.z, o.y);
  }
  if (w.heights) {
    w.heights.corners.forEach((c) => parts.push(c));
    w.heights.drops.forEach((d, i) => {
      if (d) parts.push(i, d);
    });
  }
  for (const h of w.houses) parts.push(h.x, h.z, h.rotY, h.variant);
  return hash32(...parts);
}

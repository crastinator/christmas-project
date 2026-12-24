import { DT } from '../../core/loop';
import type { Rng } from '../../core/rng';
import { EDGE_MARGIN, PLAYER_RADIUS } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import { heightAt, isChasm } from '../../world/height';
import type { Obstacle, Point, WorldData } from '../../world/types';
import { nearProtected } from '../claimed';

/** Seconds, all multiples of a tick. */
export const FIRST_STORM = 8;
export const STORM_TIME = 14;
export const CALM_MIN = 22;
export const CALM_MAX = 32;
/** Seconds into a storm when its mounds rise. */
export const MOUND_TIMES: readonly number[] = [1.5, 5, 8.5];
/** A mound sinks this long after it rose. */
export const MOUND_LIFE = 30;
export const MAX_MOUNDS = 4;
export const MOUND_RADIUS = 0.6;
/** How close to a mound's middle the elf stands to jump it. */
export const JUMP_REACH = MOUND_RADIUS + PLAYER_RADIUS + 0.3;
/** He lands this far beyond the mound's middle. */
export const LANDING = MOUND_RADIUS + PLAYER_RADIUS + 0.2;
/** A mound never rises this close to the elf. */
const ELF_CLEARANCE = MOUND_RADIUS + PLAYER_RADIUS + 0.6;
/** Nor this close to an action: a dropped present must stay in reach. */
export const ACTION_CLEARANCE = 1.6;
const MOUND_SPACING = 3;
const LANDING_DIRECTIONS = 16;
/** A jump goes over the mound: at most this far off the line from the elf through its middle. */
const MAX_TURN = (100 * Math.PI) / 180;
/** Blizzard visibility: the screen dims this much at full storm. */
export const STORM_DIM = 0.2;
/** Seconds for the storm to fill the screen and to clear again. */
export const STORM_FADE = 1;

const ticks = (s: number): number => Math.round(s / DT);

export interface Mound extends Point {
  /** Pool slot: also the id of its jump action. */
  slot: number;
  tile: number;
  /** Simulation time (s) it rose. */
  born: number;
}

/** Storms come and go on a fixed rhythm with a seeded calm between them. */
export class Storms {
  /** Tick the current or next storm starts on. */
  start: number;
  private readonly rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
    this.start = ticks(FIRST_STORM);
  }

  /** 0 calm, 1 full storm; it fades in and out over STORM_FADE. */
  level(tick: number): number {
    const t = (tick - this.start) * DT;
    if (t < 0 || t >= STORM_TIME) return 0;
    return Math.min(1, t / STORM_FADE, (STORM_TIME - t) / STORM_FADE);
  }

  /** Whether one of the storm's mounds rises on this tick. */
  moundDue(tick: number): boolean {
    return MOUND_TIMES.some((s) => tick === this.start + ticks(s));
  }

  /** Call once per tick: when a storm is over, the next one is scheduled after a calm. */
  step(tick: number): void {
    if (tick < this.start + ticks(STORM_TIME)) return;
    this.start = tick + ticks(this.rng.range(CALM_MIN, CALM_MAX));
  }
}

export const moundTile = (world: WorldData, i: number): Point => {
  const p = world.grid.pos(i);
  return world.grid.tileCenter(p.x, p.z);
};

/** A spot the elf may stand on: walkable floor on the mound's level, no hole, inside the rim. */
function standable(world: WorldData, x: number, z: number, level: number): boolean {
  const { grid } = world;
  const i = grid.worldToIndex(x, z);
  if (i < 0 || !grid.has(i, TileFlag.Walkable) || isChasm(world, i)) return false;
  if (grid.has(i, TileFlag.Fragile) || grid.has(i, TileFlag.Ice)) return false;
  if (Math.hypot(x, z) > grid.radius - EDGE_MARGIN - PLAYER_RADIUS) return false;
  return Math.abs(heightAt(world, x, z) - level) < 0.01;
}

const freeOf = (obstacles: readonly Obstacle[], x: number, z: number, gap: number): boolean =>
  obstacles.every((o) => Math.hypot(x - o.x, z - o.z) >= o.r + gap);

/** Landing spots around a mound at (x, z), starting with the straight line `angle`. */
function landings(x: number, z: number, angle: number): (Point & { turn: number })[] {
  const out: (Point & { turn: number })[] = [];
  for (let k = 0; k < LANDING_DIRECTIONS; k++) {
    const step = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
    const turn = (step * 2 * Math.PI) / LANDING_DIRECTIONS;
    const a = angle + turn;
    out.push({ x: x + Math.cos(a) * LANDING, z: z + Math.sin(a) * LANDING, turn: Math.abs(turn) });
  }
  return out;
}

/** The roads: painted ones, or in the cave, which has none, the way up and the tiles beside it. */
function roadTiles(world: WorldData): (i: number) => boolean {
  const { grid, cave } = world;
  if (!cave) return (i) => grid.has(i, TileFlag.Road);
  const way = new Set<number>();
  for (const i of cave.path) {
    const p = grid.pos(i);
    const level = heightAt(world, ...centre(world, i));
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (Math.abs(heightAt(world, ...centre(world, j)) - level) < 0.01) way.add(j);
      }
    }
  }
  return (i) => way.has(i);
}

const centre = (world: WorldData, i: number): [number, number] => {
  const c = moundTile(world, i);
  return [c.x, c.z];
};

/**
 * Tiles a mound may rise on: walkable, flat and solid all around, so the elf can always land on
 * its far side; away from protected tiles (spawn, doors, goal sites). Roads first.
 */
export function moundTiles(world: WorldData): { roads: number[]; other: number[] } {
  const { grid } = world;
  const isRoad = roadTiles(world);
  const near = nearProtected(world);
  const later = new Set(world.laterFloor);
  const roads: number[] = [];
  const other: number[] = [];
  for (const i of grid.indices((i) => grid.has(i, TileFlag.Walkable))) {
    if (near.has(i) || later.has(i)) continue;
    const c = moundTile(world, i);
    const level = heightAt(world, c.x, c.z);
    if (!standable(world, c.x, c.z, level)) continue;
    if (Math.hypot(c.x - world.spawn.x, c.z - world.spawn.z) < 3) continue;
    // Firm ground on all four sides: whichever way he comes, there is a far side to land on.
    const sides = [0, 1, 2, 3].map((k) => ({
      x: c.x + Math.cos((k * Math.PI) / 2) * LANDING,
      z: c.z + Math.sin((k * Math.PI) / 2) * LANDING,
    }));
    if (!sides.every((p) => standable(world, p.x, p.z, level))) continue;
    if (!freeOf(world.obstacles, c.x, c.z, MOUND_RADIUS + 0.1)) continue;
    (isRoad(i) ? roads : other).push(i);
  }
  return { roads, other };
}

/** Picks a free tile for the next mound, or -1 when nothing fits right now. */
export function pickMoundTile(
  world: WorldData,
  rng: Rng,
  tiles: { roads: readonly number[]; other: readonly number[] },
  free: (i: number, at: Point) => boolean,
): number {
  for (const list of [tiles.roads, tiles.other]) {
    const open = list.filter((i) => free(i, moundTile(world, i)));
    if (open.length > 0) return rng.pick(open);
  }
  return -1;
}

/** Whether a new mound at `at` keeps clear of the elf, the other mounds and the obstacles. */
export function clearForMound(
  world: WorldData,
  at: Point,
  elf: Point,
  mounds: readonly Mound[],
): boolean {
  if (Math.hypot(at.x - elf.x, at.z - elf.z) < ELF_CLEARANCE) return false;
  if (mounds.some((m) => Math.hypot(at.x - m.x, at.z - m.z) < MOUND_SPACING)) return false;
  return freeOf(world.obstacles, at.x, at.z, MOUND_RADIUS + 0.1);
}

/**
 * Where a jump from `elf` over `mound` lands: straight over if that spot is free, else the closest
 * free spot turned at most MAX_TURN. A spot `avoid` names is only taken when there is no other.
 * Null when every spot is taken (the mound then just collapses).
 */
export function landingSpot(
  world: WorldData,
  mound: Mound,
  elf: Point,
  avoid: (p: Point) => boolean = () => false,
): Point | null {
  const level = heightAt(world, mound.x, mound.z);
  const angle = Math.atan2(mound.z - elf.z, mound.x - elf.x);
  let worse: Point | null = null;
  for (const p of landings(mound.x, mound.z, angle)) {
    if (p.turn > MAX_TURN + 1e-9) continue;
    if (!standable(world, p.x, p.z, level)) continue;
    if (!freeOf(world.obstacles, p.x, p.z, PLAYER_RADIUS)) continue;
    const spot = { x: p.x, z: p.z };
    if (!avoid(spot)) return spot;
    worse ??= spot;
  }
  return worse;
}

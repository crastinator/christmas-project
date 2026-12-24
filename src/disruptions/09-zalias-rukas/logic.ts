import { DT } from '../../core/loop';
import type { Rng } from '../../core/rng';
import { EDGE_MARGIN } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import { heightAt } from '../../world/height';
import type { Point, WorldData } from '../../world/types';

export const CLOUDS = 2;
export const FOG_TAG = 'green-fog';
export const CLOUD_RADIUS = 1.6;
/** Metres per second: a slow drift the elf (4 m/s) easily walks around. */
export const CLOUD_SPEED = 0.7;
/** Seconds the Grinch takes to let the fog out: it only sends the elf back once fully out. */
export const RELEASE_TIME = 6;
/** The fog never comes this close to the start, so being sent back is always safe. */
export const SPAWN_CLEARANCE = CLOUD_RADIUS + 2.5;
/** Metres up or down it still catches the elf: less than the 1 m to the ledge above it or below. */
export const CLOUD_REACH = 0.9;
/** Metres per second it climbs or sinks where the ground under it steps. */
export const CLIMB_SPEED = 2;
/** Seconds to thin out once the globe is solved. */
export const FADE_TIME = 1.5;
/** Seconds the "back to the start" note stays. */
export const NOTE_TIME = 2.5;

export interface Cloud extends Point {
  /** The ground it lies on (metres, world y). */
  y: number;
  /** Where it drifts to; a new spot is picked on arrival. */
  to: Point;
}

/** Distance from point p to the segment a-b. */
function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = dx * dx + dz * dz;
  const k = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len)) : 0;
  return Math.hypot(p.x - (a.x + dx * k), p.z - (a.z + dz * k));
}

/** Tile centres the fog may drift over: walkable ground far enough from the start. */
export function fogSpots(world: WorldData): Point[] {
  const { grid, spawn } = world;
  return grid
    .indices((i) => grid.has(i, TileFlag.Walkable))
    .map((i) => {
      const p = grid.pos(i);
      return grid.tileCenter(p.x, p.z);
    })
    .filter(
      (c) =>
        Math.hypot(c.x - spawn.x, c.z - spawn.z) >= SPAWN_CLEARANCE &&
        Math.hypot(c.x, c.z) <= grid.radius - EDGE_MARGIN,
    );
}

/** The fog clouds: each drifts in straight lines between spots that never pass by the start. */
export class Fog {
  readonly clouds: Cloud[] = [];
  private readonly spots: readonly Point[];

  constructor(
    private readonly world: WorldData,
    private readonly rng: Rng,
  ) {
    this.spots = fogSpots(world);
    for (let k = 0; k < CLOUDS && this.spots.length > 0; k++) {
      const at = this.pickFrom(null);
      this.clouds.push({ x: at.x, z: at.z, y: this.ground(at) ?? 0, to: this.pickFrom(at) });
    }
  }

  /** A spot whose straight way from `from` keeps clear of the start (any spot if none does). */
  private pickFrom(from: Point | null): Point {
    const spawn = this.world.spawn;
    const ok = this.spots.filter(
      (s) =>
        (!from || Math.hypot(s.x - from.x, s.z - from.z) > 2) &&
        (!from || segmentDistance(spawn, from, s) >= SPAWN_CLEARANCE),
    );
    return this.rng.pick(ok.length > 0 ? ok : this.spots);
  }

  /** The floor under a point, or null over rock and the abyss. */
  private ground(p: Point): number | null {
    const { grid } = this.world;
    const i = grid.worldToIndex(p.x, p.z);
    return i >= 0 && grid.has(i, TileFlag.Walkable) ? heightAt(this.world, p.x, p.z) : null;
  }

  /** Whether a cloud lies on the elf: around him, and on his storey. */
  catches(elf: Point & { readonly y: number }): boolean {
    return this.clouds.some(
      (c) =>
        Math.hypot(elf.x - c.x, elf.z - c.z) <= CLOUD_RADIUS && Math.abs(elf.y - c.y) < CLOUD_REACH,
    );
  }

  step(): void {
    const v = CLOUD_SPEED * DT;
    for (const c of this.clouds) {
      const dx = c.to.x - c.x;
      const dz = c.to.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d <= v) {
        c.x = c.to.x;
        c.z = c.to.z;
        c.to = this.pickFrom(c);
      } else {
        c.x += (dx / d) * v;
        c.z += (dz / d) * v;
      }
      const climb = (this.ground(c) ?? c.y) - c.y;
      c.y += Math.sign(climb) * Math.min(Math.abs(climb), CLIMB_SPEED * DT);
    }
  }
}

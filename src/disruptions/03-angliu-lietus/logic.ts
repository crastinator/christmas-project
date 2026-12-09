import type { Rng } from '../../core/rng';
import type { WorldData } from '../../world/flatWorld';
import { TileFlag } from '../../world/grid';

/** The Grinch's first volley comes 6 s into the globe, then every 12–18 s. */
export const FIRST_VOLLEY_TICKS = 6 * 60;
const VOLLEY_MIN_TICKS = 12 * 60;
const VOLLEY_MAX_TICKS = 18 * 60;
const LUMPS_MIN = 1;
const LUMPS_MAX = 3;
/** Ticks between lumps of one volley. */
const LUMP_STAGGER = 20;
/** From over the dome rim to the ground: 1.5 s, long enough to see the landing marker. */
export const FLIGHT_TICKS = 90;
/** The first lump of every volley lands this far from the elf. */
export const AIM_MIN = 1.5;
export const AIM_MAX = 4;
/** Only coal shattering this close to the elf darkens the screen (it is then on screen). */
export const DARK_RADIUS = 6;
/** Darkness: 0.25 s fade-in, full until 1.5 s, slow fade-out until exactly 3.0 s. */
export const FADE_IN_TICKS = 15;
export const HOLD_END_TICKS = 90;
export const DARK_TICKS = 180;
/** Full smoke takes visibility to 1 − 0.65 = 0.35, never to 0. */
export const DARK_DEPTH = 0.65;
/** Launch height of a lump over the rim. */
const LAUNCH_Y = 7;
const LAND_TRIES = 12;
const OBSTACLE_MARGIN = 0.3;

export interface CoalLump {
  readonly id: number;
  readonly fromX: number;
  readonly fromZ: number;
  readonly x: number;
  readonly z: number;
  /** Ticks until it is thrown; then ticks in flight. */
  wait: number;
  t: number;
}

export interface CoalImpact {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly tick: number;
  /** True when it was close enough to darken the screen. */
  readonly near: boolean;
}

/** Darkness level 0..1 at `t` ticks after the (refreshed) start; −1 means no smoke. */
export function darkness(t: number): number {
  if (t < 0 || t >= DARK_TICKS) return 0;
  if (t < HOLD_END_TICKS) return Math.min(1, (t + 1) / FADE_IN_TICKS);
  return (DARK_TICKS - t) / (DARK_TICKS - HOLD_END_TICKS);
}

/**
 * Where the darkness clock restarts when new smoke arrives. It never drops the current darkness
 * and never goes past full: repeated hits extend the darkness instead of stacking it.
 */
export function refreshDark(t: number): number {
  if (t < 0 || t >= DARK_TICKS) return 0;
  if (t < HOLD_END_TICKS) return Math.min(t, FADE_IN_TICKS - 1);
  return Math.max(0, Math.ceil(darkness(t) * FADE_IN_TICKS) - 1);
}

/** The Grinch's coal: volleys, flights, impacts and the smoke clock. Headless and deterministic. */
export class CoalRain {
  readonly lumps: CoalLump[] = [];
  /** Recent impacts, newest last; the view picks up the ones it has not seen. */
  readonly impacts: CoalImpact[] = [];
  /** Ticks since the darkness (re)started, −1 when clear. */
  darkT = -1;
  private nextVolley = FIRST_VOLLEY_TICKS;
  private ids = 0;
  private calmed = false;

  constructor(
    private readonly world: WorldData,
    private readonly rng: Rng,
  ) {}

  get level(): number {
    return darkness(this.darkT);
  }

  /** One simulation step. Returns the impacts of this tick. */
  step(px: number, pz: number, tick: number): CoalImpact[] {
    if (this.darkT >= 0 && ++this.darkT >= DARK_TICKS) this.darkT = -1;

    if (!this.calmed && --this.nextVolley <= 0) {
      this.volley(px, pz);
      this.nextVolley = this.rng.int(VOLLEY_MIN_TICKS, VOLLEY_MAX_TICKS);
    }

    const landed: CoalImpact[] = [];
    for (let i = this.lumps.length - 1; i >= 0; i--) {
      const c = this.lumps[i];
      if (!c) continue;
      if (c.wait > 0) {
        c.wait--;
        continue;
      }
      if (++c.t < FLIGHT_TICKS) continue;
      this.lumps.splice(i, 1);
      const near = !this.calmed && Math.hypot(c.x - px, c.z - pz) <= DARK_RADIUS;
      landed.push({ id: c.id, x: c.x, z: c.z, tick, near });
    }
    landed.sort((a, b) => a.id - b.id);
    for (const hit of landed) {
      if (hit.near) this.darkT = refreshDark(this.darkT);
      this.impacts.push(hit);
    }
    if (this.impacts.length > 32) this.impacts.splice(0, this.impacts.length - 32);
    return landed;
  }

  /**
   * The globe is solved: no more volleys, and coal still in the air lands without smoke, so the
   * win moment and the flight home are not darkened. Smoke already on screen fades as usual.
   */
  calm(): void {
    this.calmed = true;
  }

  /** Throws a volley right now (tests, debug). */
  volley(px: number, pz: number): void {
    const n = this.rng.int(LUMPS_MIN, LUMPS_MAX);
    for (let k = 0; k < n; k++) {
      const target = k === 0 ? this.aimNear(px, pz) : this.anywhere();
      if (!target) continue;
      const a = this.rng.range(0, Math.PI * 2);
      const rim = this.world.grid.radius + 1.5;
      this.lumps.push({
        id: ++this.ids,
        fromX: Math.cos(a) * rim,
        fromZ: Math.sin(a) * rim,
        x: target.x,
        z: target.z,
        wait: k * LUMP_STAGGER,
        t: 0,
      });
    }
  }

  private aimNear(px: number, pz: number): { x: number; z: number } | null {
    for (let i = 0; i < LAND_TRIES; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const d = this.rng.range(AIM_MIN, AIM_MAX);
      const p = { x: px + Math.cos(a) * d, z: pz + Math.sin(a) * d };
      if (this.canLand(p.x, p.z)) return p;
    }
    return this.anywhere();
  }

  private anywhere(): { x: number; z: number } | null {
    const r = this.world.grid.radius - 1;
    for (let i = 0; i < LAND_TRIES; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const d = Math.sqrt(this.rng.next()) * r;
      const p = { x: Math.cos(a) * d, z: Math.sin(a) * d };
      if (this.canLand(p.x, p.z)) return p;
    }
    return null;
  }

  /** On the snow inside the globe, not inside a house, rock or the tree. */
  canLand(x: number, z: number): boolean {
    const { grid, heights } = this.world;
    if (Math.hypot(x, z) > grid.radius - 1) return false;
    if (heights) {
      const i = grid.worldToIndex(x, z);
      if (!grid.has(i, TileFlag.Walkable) || heights.rails[i]) return false;
    }
    return this.world.obstacles.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + OBSTACLE_MARGIN);
  }
}

/** Position of a lump in flight, `ticks` (fractional) after it was thrown. */
export function lumpPosition(c: CoalLump, ticks: number): { x: number; y: number; z: number } {
  const k = Math.min(1, Math.max(0, ticks / FLIGHT_TICKS));
  return {
    x: c.fromX + (c.x - c.fromX) * k,
    y: LAUNCH_Y * (1 - k) + 4 * k * (1 - k),
    z: c.fromZ + (c.z - c.fromZ) * k,
  };
}

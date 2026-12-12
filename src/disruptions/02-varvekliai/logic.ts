import type { Rng } from '../../core/rng';
import { PLAYER_RADIUS } from '../../sim/simulation';
import type { Rock, WorldData } from '../../world/flatWorld';

/** The elf this close (m, horizontally) to an icicle's drop point makes it tremble. */
export const TRIGGER_RADIUS = 1.6;
/** Trembling lasts exactly 1.0 s before the icicle lets go. */
export const TREMBLE_TICKS = 60;
/** Free fall from the overhang to the ground. */
export const FALL_TICKS = 12;
/** The elf's centre within this distance of the drop point when it lands is a hit. */
export const HIT_RADIUS = 0.7;
/**
 * The elf counts for an icicle only this close (m) to the height of the ground it falls to: on a
 * mountain, the turn above or below is within reach on the map but out of its way.
 */
export const HEIGHT_REACH = 0.6;
export const STUN_TICKS = 30;
const KNOCKBACK_SPEED = 6;
/** A shattered icicle grows back after 20 s. */
export const REGROW_TICKS = 20 * 60;
const MAX_PER_ROCK = 3;
/** The rock's top juts out past its footprint; icicles hang from that lip. */
export const OVERHANG = 1.1;

export type IcicleState = 'hanging' | 'trembling' | 'falling' | 'shattered';

export interface Icicle {
  readonly id: number;
  /** Drop point on the ground; the icicle hangs straight above it. */
  readonly x: number;
  readonly z: number;
  /** Height of the icicle's root under the overhang, and of the ground it falls to. */
  readonly y: number;
  readonly ground: number;
  readonly length: number;
  /** Unit vector from the rock centre outwards; knockback falls back to it. */
  readonly nx: number;
  readonly nz: number;
  state: IcicleState;
  /** Ticks spent in the current state. */
  t: number;
}

export interface IcicleHit {
  icicle: Icicle;
  vx: number;
  vz: number;
}

/**
 * Icicles hang along each rock's overhang, spread around it, never over protected tiles; and under
 * every one of the world's overhangs (the ledges and the hall vault of globe 4), which the
 * generator already keeps clear.
 */
export function placeIcicles(world: WorldData, rng: Rng): Icicle[] {
  const out: Icicle[] = [];
  const limit = world.grid.radius - 0.5 - PLAYER_RADIUS;
  for (const rock of world.rocks) {
    const n = rng.int(2, MAX_PER_ROCK);
    const offset = rng.range(0, Math.PI * 2);
    for (let k = 0; k < n; k++) {
      const a = offset + ((k + rng.range(-0.2, 0.2)) / n) * Math.PI * 2;
      const icicle = icicleAt(rock, a, out.length, rng.range(0.4, 0.55));
      const r = Math.hypot(icicle.x, icicle.z);
      const tile = world.grid.worldToIndex(icicle.x, icicle.z);
      if (r > limit || tile < 0 || world.protectedTiles.has(tile)) continue;
      out.push(icicle);
    }
  }
  for (const o of world.overhangs) {
    if (world.grid.worldToIndex(o.x, o.z) < 0) continue;
    out.push({
      id: out.length,
      x: o.x,
      z: o.z,
      y: o.y,
      ground: o.ground,
      length: Math.min(0.55, (o.y - o.ground) * 0.45),
      nx: o.nx,
      nz: o.nz,
      state: 'hanging',
      t: 0,
    });
  }
  return out;
}

function icicleAt(rock: Rock, angle: number, id: number, length: number): Icicle {
  const nx = Math.cos(angle);
  const nz = Math.sin(angle);
  return {
    id,
    x: rock.x + nx * rock.r * OVERHANG,
    z: rock.z + nz * rock.r * OVERHANG,
    y: rock.h * 0.6,
    ground: 0,
    length,
    nx,
    nz,
    state: 'hanging',
    t: 0,
  };
}

/**
 * Advances every icicle by one tick. `triggered` holds the ids whose trigger area the elf stands in;
 * `py` is the elf's height. Returns the first icicle that landed on the elf this tick, with its
 * knockback velocity.
 */
export function stepIcicles(
  icicles: readonly Icicle[],
  triggered: ReadonlySet<number>,
  px: number,
  pz: number,
  py: number,
): IcicleHit | null {
  let hit: IcicleHit | null = null;
  for (const c of icicles) {
    const level = Math.abs(py - c.ground) <= HEIGHT_REACH;
    switch (c.state) {
      case 'hanging':
        if (level && triggered.has(c.id)) setState(c, 'trembling');
        break;
      case 'trembling':
        if (++c.t >= TREMBLE_TICKS) setState(c, 'falling');
        break;
      case 'falling':
        if (++c.t >= FALL_TICKS) {
          setState(c, 'shattered');
          const dx = px - c.x;
          const dz = pz - c.z;
          const d = Math.hypot(dx, dz);
          if (!hit && level && d <= HIT_RADIUS) {
            const [ux, uz] = d > 1e-3 ? [dx / d, dz / d] : [c.nx, c.nz];
            hit = { icicle: c, vx: ux * KNOCKBACK_SPEED, vz: uz * KNOCKBACK_SPEED };
          }
        }
        break;
      case 'shattered':
        if (++c.t >= REGROW_TICKS) setState(c, 'hanging');
        break;
    }
  }
  return hit;
}

function setState(c: Icicle, state: IcicleState): void {
  c.state = state;
  c.t = 0;
}

/** Height of the icicle's root at a fractional tick into its fall. */
export function fallDrop(c: Icicle, ticks: number): number {
  const k = Math.min(1, Math.max(0, ticks / FALL_TICKS));
  return (c.y - c.length - c.ground) * k * k;
}

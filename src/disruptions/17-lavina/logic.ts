import { DT } from '../../core/loop';
import type { Rng } from '../../core/rng';
import { PLAYER_RADIUS } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import { edgeOpen, heightAt, openFrom } from '../../world/height';
import type { Obstacle, Point, WorldData } from '../../world/types';
import { sameStorey, type Target } from '../target';

/** The first avalanche 8 s into the globe, then one every 15–20 s. */
export const FIRST_AVALANCHE = 8 * 60;
const AVALANCHE_MIN = 15 * 60;
const AVALANCHE_MAX = 20 * 60;
/** 1.5 s of rumbling snow on the slope before the first bauble rolls. */
export const WARN_TICKS = 90;
export const BAUBLES = 6;
export const RELEASE_GAP = 15;
export const BAUBLE_RADIUS = 0.45;
export const HIT_RADIUS = BAUBLE_RADIUS + PLAYER_RADIUS;
/** m/s at release, the downhill pull (m/s²) and the most a bauble reaches. */
export const START_SPEED = 2.5;
export const SLOPE_PULL = 1.5;
export const MAX_SPEED = 4.5;
/** Share of the speed a bauble keeps across a bounce; bounces turn it up to ±BOUNCE_TURN rad. */
export const RESTITUTION = 0.8;
const BOUNCE_TURN = 0.3;
/** A bauble breaks by itself after 8 s. */
export const BAUBLE_LIFE = 8 * 60;
/** m/s: the shattering bauble throws the elf along its way. */
export const KNOCKBACK = 4;
/** A globe with more height than this (m) has a hill: its bottom is the lowest walkable ground. */
const HILL = 1;
const BOTTOM_BAND = 0.3;
/** On flat ground the bottom is a band this deep (m) at one side of the globe. */
const FLAT_BAND = 3;
/** The top of the slope: walkable tiles within this many steps of the farthest from the bottom. */
const TOP_STEPS = 3;
/** An avalanche starts this many steps (m along the slope) above the elf, so it rolls down to him. */
export const ABOVE_MIN = 8;
export const ABOVE_MAX = 14;
/** Never released closer than this to the elf. */
const ELF_CLEARANCE = 3;
export const COLORS = 4;

export interface Bauble extends Point {
  readonly id: number;
  vx: number;
  vz: number;
  age: number;
  readonly color: number;
}

export interface AvalancheStep {
  released: Bauble[];
  /** Broke this tick: on the elf, or by age. */
  shattered: Bauble[];
  /** Push (m/s) from the bauble that broke on the elf. */
  hit: { vx: number; vz: number } | null;
}

/**
 * „Žaisliukų lavina“: big tree baubles roll down from the top of the slope with the snow, bounce
 * off walls and obstacles to the sides, and break on the elf.
 */
export class Avalanche {
  readonly baubles: Bauble[] = [];
  /** Walkable tile centres at the top of the slope. */
  readonly slopeTop: readonly Point[];
  /** Where the coming (or rolling) avalanche starts: chosen above the elf when the rumble begins. */
  releaseFrom: readonly Point[] = [];
  /** Per tile, steps down the slope to the bottom (-1: off the slope). */
  private readonly steps: Int32Array;
  private readonly centres: readonly Point[];
  private readonly tiles: readonly number[];
  /** Per tile, the unit pull (x, z) down the slope: towards walkable ground nearer the bottom. */
  private readonly flow: Float32Array;
  private nextAvalanche = FIRST_AVALANCHE;
  private warn = 0;
  private left = 0;
  private gap = 0;
  private ids = 0;
  private calmed = false;

  constructor(
    private readonly world: WorldData,
    private readonly rng: Rng,
  ) {
    const { grid } = world;
    const centre = (i: number): Point => {
      const p = grid.pos(i);
      return grid.tileCenter(p.x, p.z);
    };
    const tiles = grid.indices((i) => grid.has(i, TileFlag.Walkable));
    const height = tiles.map((i) => {
      const c = centre(i);
      return heightAt(world, c.x, c.z);
    });
    const lowest = Math.min(...height);
    let bottom: number[];
    if (Math.max(...height) - lowest > HILL) {
      bottom = tiles.filter((_, k) => (height[k] ?? 0) <= lowest + BOTTOM_BAND);
    } else {
      const angle = rng.range(0, Math.PI * 2);
      const along = (i: number) => {
        const c = centre(i);
        return c.x * Math.cos(angle) + c.z * Math.sin(angle);
      };
      const edge = Math.min(...tiles.map(along));
      bottom = tiles.filter((i) => along(i) <= edge + FLAT_BAND);
    }

    // Steps to the bottom over edges a bauble can roll across (ramps, not cliffs; ledges only
    // down): the slope runs down them, also along a winding path.
    const steps = new Int32Array(grid.size * grid.size).fill(-1);
    const queue = [...bottom];
    for (const i of bottom) steps[i] = 0;
    const sides = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q] ?? 0;
      const p = grid.pos(i);
      for (const [dx, dz] of sides) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (steps[j] !== -1 || !grid.has(j, TileFlag.Walkable)) continue;
        if (!edgeOpen(world, j, -dx, -dz)) continue;
        steps[j] = (steps[i] ?? 0) + 1;
        queue.push(j);
      }
    }
    this.steps = steps;
    this.tiles = tiles;
    this.centres = tiles.map(centre);
    const farthest = Math.max(...tiles.map((i) => steps[i] ?? 0));
    this.slopeTop = tiles.filter((i) => (steps[i] ?? 0) >= farthest - TOP_STEPS).map(centre);

    this.flow = new Float32Array(grid.size * grid.size * 2);
    for (const i of tiles) {
      const p = grid.pos(i);
      let fx = 0;
      let fz = 0;
      for (const [dx, dz] of sides) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (steps[j] !== (steps[i] ?? 0) - 1 || !edgeOpen(world, i, dx, dz)) continue;
        fx += dx;
        fz += dz;
      }
      const len = Math.hypot(fx, fz);
      if (len === 0) continue;
      this.flow[i * 2] = fx / len;
      this.flow[i * 2 + 1] = fz / len;
    }
  }

  /** The unit pull down the slope at (x, z); zero at the bottom and off walkable ground. */
  downhill(x: number, z: number): Point {
    const i = this.world.grid.worldToIndex(x, z);
    if (i < 0) return { x: 0, z: 0 };
    return { x: this.flow[i * 2] ?? 0, z: this.flow[i * 2 + 1] ?? 0 };
  }

  /** The rumble before the baubles: true while the snow warns of the next avalanche. */
  get rumbling(): boolean {
    return this.warn > 0 || this.left > 0;
  }

  /** The globe is solved: no more avalanches; returns the baubles still rolling, to shatter. */
  calm(): Bauble[] {
    this.calmed = true;
    this.warn = 0;
    this.left = 0;
    return this.baubles.splice(0);
  }

  private reaches(elf: Target, b: Bauble): boolean {
    const touching = Math.hypot(elf.x - b.x, elf.z - b.z) < HIT_RADIUS;
    return touching && !elf.airborne && sameStorey(this.world, elf, b);
  }

  step(elf: Target, obstacles: readonly Obstacle[]): AvalancheStep {
    const out: AvalancheStep = { released: [], shattered: [], hit: null };
    for (let i = this.baubles.length - 1; i >= 0; i--) {
      const b = this.baubles[i];
      if (!b) continue;
      this.roll(b, obstacles);
      const onElf = !out.hit && this.reaches(elf, b);
      if (onElf) {
        const v = Math.hypot(b.vx, b.vz) || 1;
        out.hit = { vx: (b.vx / v) * KNOCKBACK, vz: (b.vz / v) * KNOCKBACK };
      }
      if (onElf || ++b.age >= BAUBLE_LIFE) {
        this.baubles.splice(i, 1);
        out.shattered.push(b);
      }
    }
    if (this.warn > 0) {
      if (--this.warn === 0) {
        this.left = BAUBLES;
        this.gap = 0;
      }
    } else if (!this.calmed && this.left === 0 && --this.nextAvalanche <= 0) {
      this.nextAvalanche = this.rng.int(AVALANCHE_MIN, AVALANCHE_MAX);
      this.warn = WARN_TICKS;
      this.releaseFrom = this.above(elf);
    }
    if (this.left > 0 && --this.gap <= 0) {
      this.left--;
      this.gap = RELEASE_GAP;
      const b = this.release(elf);
      if (b) out.released.push(b);
    }
    return out;
  }

  /** Steps down the slope from (x, z) to the bottom; -1 off the slope. */
  slopeSteps(x: number, z: number): number {
    const i = this.world.grid.worldToIndex(x, z);
    return i < 0 ? -1 : (this.steps[i] ?? -1);
  }

  /** The slope ABOVE_MIN–ABOVE_MAX steps above the elf; near the top, the top itself. */
  private above(elf: Point): Point[] {
    const own = this.slopeSteps(elf.x, elf.z);
    const band = this.centres.filter((_, k) => {
      const n = this.steps[this.tiles[k] ?? 0] ?? -1;
      return own >= 0 && n >= own + ABOVE_MIN && n <= own + ABOVE_MAX;
    });
    return band.length > 0 ? band : [...this.slopeTop];
  }

  private release(elf: Point): Bauble | null {
    const spots = this.releaseFrom.filter(
      (p) => Math.hypot(p.x - elf.x, p.z - elf.z) >= ELF_CLEARANCE,
    );
    if (spots.length === 0) return null;
    const at = this.rng.pick(spots);
    const down = this.downhill(at.x, at.z);
    const turn = this.rng.range(-0.4, 0.4);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const b: Bauble = {
      id: this.ids++,
      x: at.x,
      z: at.z,
      vx: (down.x * c - down.z * s) * START_SPEED,
      vz: (down.x * s + down.z * c) * START_SPEED,
      age: 0,
      color: this.rng.int(0, COLORS - 1),
    };
    this.baubles.push(b);
    return b;
  }

  /** One tick of rolling: the slope pulls it down, walls and obstacles throw it back. */
  roll(b: Bauble, obstacles: readonly Obstacle[]): void {
    const down = this.downhill(b.x, b.z);
    b.vx += down.x * SLOPE_PULL * DT;
    b.vz += down.z * SLOPE_PULL * DT;
    const speed = Math.hypot(b.vx, b.vz);
    if (speed > MAX_SPEED) {
      b.vx *= MAX_SPEED / speed;
      b.vz *= MAX_SPEED / speed;
    }
    const nx = b.x + b.vx * DT;
    if (this.open(b, nx + Math.sign(b.vx) * BAUBLE_RADIUS, b.z)) b.x = nx;
    else this.bounce(b, -Math.sign(b.vx), 0);
    const nz = b.z + b.vz * DT;
    if (this.open(b, b.x, nz + Math.sign(b.vz) * BAUBLE_RADIUS)) b.z = nz;
    else this.bounce(b, 0, -Math.sign(b.vz));
    for (const o of obstacles) {
      const dx = b.x - o.x;
      const dz = b.z - o.z;
      const d = Math.hypot(dx, dz);
      const reach = o.r + BAUBLE_RADIUS;
      if (d >= reach || d === 0) continue;
      const out = { x: o.x + (dx / d) * reach, z: o.z + (dz / d) * reach };
      // Pushed clear of the obstacle, but never across a wall or a cliff.
      if (this.open(b, out.x, out.z)) {
        b.x = out.x;
        b.z = out.z;
      }
      this.bounce(b, dx / d, dz / d);
    }
  }

  /** Off a surface with outward normal (nx, nz): reflected, RESTITUTION of it kept, turned a bit. */
  private bounce(b: Bauble, nx: number, nz: number): void {
    const into = b.vx * nx + b.vz * nz;
    if (into >= 0) return;
    b.vx -= (1 + RESTITUTION) * into * nx;
    b.vz -= (1 + RESTITUTION) * into * nz;
    const turn = this.rng.range(-BOUNCE_TURN, BOUNCE_TURN);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const vx = b.vx;
    b.vx = vx * c - b.vz * s;
    b.vz = vx * s + b.vz * c;
  }

  /** Whether the bauble at `from` may roll on to (x, z): walkable, and no cliff or rail between. */
  private open(from: Point, x: number, z: number): boolean {
    const { grid } = this.world;
    const a = grid.worldToIndex(from.x, from.z);
    const b = grid.worldToIndex(x, z);
    if (b < 0 || !grid.has(b, TileFlag.Walkable)) return false;
    return a === b || openFrom(this.world, a, b);
  }
}

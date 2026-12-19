import type { Rng } from '../../core/rng';
import { isoAzimuth } from '../../input/iso';
import { PLAYER_RADIUS } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import type { Obstacle, Point, WorldData } from '../../world/types';
import { nearProtected } from '../claimed';

/** The first laugh 6 s into the globe, then one every 16–22 s. */
export const FIRST_LAUGH = 6 * 60;
const LAUGH_MIN = 16 * 60;
const LAUGH_MAX = 22 * 60;
/** „CHA CHA CHA“: three words a laugh, 0.6 s apart, each aimed where the elf is then. */
export const WORD = ['C', 'H', 'A'] as const;
export const WORDS = 3;
export const WORD_GAP = 36;
/** 1.2 s from the shadow showing to the letter hitting the ground. */
export const FALL_TICKS = 72;
/** A landed letter stands in the way for 10 s. */
export const LETTER_LIFE = 600;
export const LETTER_RADIUS = 0.35;
export const LETTER_SPACING = 0.9;
export const HIT_RADIUS = LETTER_RADIUS + PLAYER_RADIUS;
export const STUN_TICKS = 30;
/** m/s: a letter that lands on the elf throws him out from under it. */
export const KNOCKBACK = 4;
const SPAWN_CLEARANCE = 1.5;

export type Glyph = (typeof WORD)[number];

export interface Letter extends Point {
  readonly id: number;
  readonly glyph: Glyph;
  /** Ticks until it lands; 0 once down. */
  fall: number;
  /** Ticks it has stood since landing. */
  age: number;
  /** Down and standing as an obstacle (not a letter that shattered on the elf or a doorstep). */
  standing: boolean;
}

export interface LaughStep {
  /** Push for the elf when a letter landed on him, else null. */
  hit: { vx: number; vz: number } | null;
  /** Letters that landed this tick and now stand in the way. */
  landed: Letter[];
  /** Standing letters whose time is up. */
  gone: Letter[];
}

/** The Grinch's laugh: words of falling letters. Headless and deterministic. */
export class Laughter {
  readonly letters: Letter[] = [];
  /** Tick of the last laugh, for the HUD. */
  laughedAt = -Infinity;
  private nextLaugh = FIRST_LAUGH;
  /** Words still to drop in the current laugh, and ticks until the next of them. */
  private wordsLeft = 0;
  private wordWait = 0;
  private ids = 0;
  private calmed = false;
  private readonly kept: Set<number>;

  constructor(
    private readonly world: WorldData,
    private readonly rng: Rng,
  ) {
    this.kept = nearProtected(world);
  }

  /** `azimuth`: the camera's, so each word lands reading left to right on the screen. */
  step(
    elf: Point,
    obstacles: readonly Obstacle[],
    tick: number,
    azimuth = isoAzimuth(0),
  ): LaughStep {
    const out: LaughStep = { hit: null, landed: [], gone: [] };
    for (let i = this.letters.length - 1; i >= 0; i--) {
      const l = this.letters[i];
      if (!l) continue;
      if (l.fall > 0) {
        if (--l.fall > 0) continue;
        const dx = elf.x - l.x;
        const dz = elf.z - l.z;
        const d = Math.hypot(dx, dz);
        if (d < HIT_RADIUS) {
          // Straight down onto him: push him on along his way out, never into it.
          out.hit =
            d > 1e-6
              ? { vx: (dx / d) * KNOCKBACK, vz: (dz / d) * KNOCKBACK }
              : { vx: KNOCKBACK, vz: 0 };
          this.letters.splice(i, 1);
          continue;
        }
        if (!this.canStand(l, obstacles)) {
          this.letters.splice(i, 1);
          continue;
        }
        l.standing = true;
        out.landed.push(l);
        continue;
      }
      if (++l.age >= LETTER_LIFE) {
        this.letters.splice(i, 1);
        out.gone.push(l);
      }
    }
    // Words drop after the update, so a new letter falls exactly FALL_TICKS from this tick on.
    if (!this.calmed && --this.nextLaugh <= 0) {
      this.nextLaugh = this.rng.int(LAUGH_MIN, LAUGH_MAX);
      this.laughedAt = tick;
      this.wordsLeft = WORDS;
      this.wordWait = 0;
    }
    if (this.wordsLeft > 0 && --this.wordWait <= 0) {
      this.drop(elf, azimuth);
      this.wordsLeft--;
      this.wordWait = WORD_GAP;
    }

    return out;
  }

  /** The globe is solved: no more laughs, and letters still in the air vanish. */
  calm(): void {
    this.calmed = true;
    this.wordsLeft = 0;
    for (let i = this.letters.length - 1; i >= 0; i--) {
      if (this.letters[i]?.fall) this.letters.splice(i, 1);
    }
  }

  /** One word in a row along the screen's right, its middle letter over the elf. */
  private drop(elf: Point, azimuth: number): void {
    const ux = Math.cos(azimuth);
    const uz = -Math.sin(azimuth);
    WORD.forEach((glyph, k) => {
      const off = (k - 1) * LETTER_SPACING;
      const p = { x: elf.x + ux * off, z: elf.z + uz * off };
      if (!this.inGlobe(p)) return;
      this.letters.push({ id: ++this.ids, glyph, ...p, fall: FALL_TICKS, age: 0, standing: false });
    });
  }

  private inGlobe(p: Point): boolean {
    return Math.hypot(p.x, p.z) <= this.world.grid.radius - 0.6;
  }

  /**
   * Where a landed letter may stay: walkable ground, off the start, doorsteps, goals and the ways
   * kept clear, and clear of every obstacle and standing letter. Elsewhere it shatters on landing.
   */
  private canStand(p: Point, obstacles: readonly Obstacle[]): boolean {
    const { grid, spawn } = this.world;
    const i = grid.worldToIndex(p.x, p.z);
    if (!grid.has(i, TileFlag.Walkable) || this.kept.has(i)) return false;
    if (this.world.heights?.rails[i]) return false;
    if (Math.hypot(p.x - spawn.x, p.z - spawn.z) < SPAWN_CLEARANCE) return false;
    return obstacles.every((o) => Math.hypot(p.x - o.x, p.z - o.z) >= o.r + LETTER_RADIUS);
  }
}

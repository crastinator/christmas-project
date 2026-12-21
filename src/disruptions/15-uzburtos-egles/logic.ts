import type { Rng } from '../../core/rng';
import type { Glade, Point } from '../../world/types';

export const SPRUCES = 4;
/** The first round shows 2 spruces, each next one more; the third finishes the spell. */
export const START_LENGTH = 2;
export const ROUNDS = 3;

/** The camera needs this long to come to rest before the first show. */
export const ENTER_TICKS = 90;
/** The show: 1 s to get ready, each spruce lit for 1 s with 0.4 s of dark between them. */
export const SHOW_LEAD = 60;
export const SHOW_ON = 60;
export const SHOW_GAP = 24;
/** A right round rests on its new crystal before the longer show. */
export const NEXT_PAUSE = 45;
/** After a mistake everything starts over 2 s later. */
export const WRONG_PAUSE = 120;
/** A right touch answers with a flash; touches in its first part (a double press) do not count. */
export const FLASH = 24;
export const TOUCH_LOCK = 18;
/** The two scenes: finding the glade (6 s) and the way opening (4.5 s). */
export const INTRO_TICKS = 360;
export const WIN_TICKS = 270;

/** Less than half the distance between any two spruces, so the elf only ever reaches one. */
export const TOUCH_REACH = 1.28;
/** Where the elf can begin, around the middle of the glade. */
export const START_REACH = 1.7;

/** A world point in the glade's own frame: x across, z from the barrier towards the plaza. */
export function inGlade(glade: Glade, p: Point): Point {
  const dx = p.x - glade.x;
  const dz = p.z - glade.z;
  const c = Math.cos(glade.rotY);
  const s = Math.sin(glade.rotY);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** The elf has come up to the glade: past its edge towards the barrier, on this side of it. */
export function atGlade(glade: Glade, p: Point): boolean {
  const l = inGlade(glade, p);
  return Math.abs(l.x) < 4.4 && l.z > 0.4 && l.z < 3.2;
}

/** The elf has walked off, past what the puzzle's camera shows: he leaves the puzzle. */
export function leftGlade(glade: Glade, p: Point): boolean {
  const l = inGlade(glade, p);
  return Math.abs(l.x) > 5 || l.z > 4.8;
}

export type Phase =
  /** Not found yet. */
  | 'hidden'
  /** The scene that shows what is shut and by what. */
  | 'intro'
  /** The elf may begin, or walk away. */
  | 'ready'
  /** The camera takes its place. */
  | 'enter'
  | 'show'
  | 'input'
  | 'next'
  | 'wrong'
  /** The scene in which the way opens. */
  | 'win'
  | 'open';

/**
 * The spruces' spell. One order of all four is drawn for the whole globe; round after round shows
 * its first 2, 3, 4 and wants them touched back. A mistake starts over from the first round with
 * the same order. No clock ever runs against the player.
 */
export class Spell {
  phase: Phase = 'hidden';
  /** Ticks in the current phase. */
  t = 0;
  /** Every spruce once. */
  readonly order: readonly number[];
  /** Rounds done: the lit crystals of the lock. */
  round = 0;
  /** Right touches so far in this round. */
  entered = 0;
  /** The last touch and its age in ticks, for the flash. */
  touched: { tree: number; right: boolean; age: number } | null = null;

  constructor(rng: Rng) {
    this.order = rng.shuffle(Array.from({ length: SPRUCES }, (_, i) => i));
  }

  /** How many spruces this round shows. */
  get length(): number {
    return Math.min(SPRUCES, START_LENGTH + Math.min(this.round, ROUNDS - 1));
  }

  get showTicks(): number {
    return SHOW_LEAD + this.length * SHOW_ON + (this.length - 1) * SHOW_GAP;
  }

  /** The spruce the show lights right now, or -1. */
  get lit(): number {
    if (this.phase !== 'show' || this.t < SHOW_LEAD) return -1;
    const at = this.t - SHOW_LEAD;
    const k = Math.floor(at / (SHOW_ON + SHOW_GAP));
    return k < this.length && at % (SHOW_ON + SHOW_GAP) < SHOW_ON ? (this.order[k] ?? -1) : -1;
  }

  /** Whether the elf is in the puzzle (its camera, its rules), scenes aside. */
  get solving(): boolean {
    return ['enter', 'show', 'input', 'next', 'wrong'].includes(this.phase);
  }

  get canTouch(): boolean {
    return this.phase === 'input' && !(this.touched && this.touched.age < TOUCH_LOCK);
  }

  step(): void {
    this.t++;
    if (this.touched && ++this.touched.age >= FLASH && this.phase !== 'wrong') this.touched = null;
    const after = (ticks: number, next: Phase): void => {
      if (this.t >= ticks) this.enter(next);
    };
    if (this.phase === 'intro') after(INTRO_TICKS, 'ready');
    else if (this.phase === 'enter') after(ENTER_TICKS, 'show');
    else if (this.phase === 'show') after(this.showTicks, 'input');
    else if (this.phase === 'next') after(NEXT_PAUSE, 'show');
    else if (this.phase === 'wrong') after(WRONG_PAUSE, 'show');
    else if (this.phase === 'win') after(WIN_TICKS, 'open');
  }

  discover(): void {
    if (this.phase === 'hidden') this.enter('intro');
  }

  begin(): void {
    if (this.phase !== 'ready') return;
    this.round = 0;
    this.enter('enter');
  }

  /** Shows this round again; the rounds done stay done. */
  replay(): void {
    if (this.phase === 'input') this.enter('show');
  }

  /** Skips a scene to the state it ends in. */
  skip(): void {
    if (this.phase === 'intro') this.enter('ready');
    else if (this.phase === 'win') this.enter('open');
  }

  /** Walks away from the puzzle: not a mistake, but it starts from the first round next time. */
  leave(): void {
    if (!this.solving) return;
    this.round = 0;
    this.enter('ready');
  }

  /** The elf touches spruce `i`; null when touches do not count now. */
  touch(i: number): 'right' | 'round' | 'wrong' | 'open' | null {
    if (!this.canTouch) return null;
    const right = this.order[this.entered] === i;
    if (!right) {
      this.round = 0;
      this.enter('wrong');
    } else if (++this.entered === this.length) {
      this.round++;
      this.enter(this.round === ROUNDS ? 'win' : 'next');
    }
    this.touched = { tree: i, right, age: 0 };
    if (!right) return 'wrong';
    return this.round === ROUNDS ? 'open' : this.entered === 0 ? 'round' : 'right';
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
    this.entered = 0;
    this.touched = null;
  }
}

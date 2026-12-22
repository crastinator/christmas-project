import { MathUtils, Vector3 } from 'three';
import type { StringKey } from '../i18n';

/** A camera framing: where it stands, what it looks at, vertical field of view in degrees. */
export interface ShotPose {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
}

/**
 * One camera shot. The camera travels from the previous shot for `move` seconds starting at `at`
 * (0 = a cut through black), then drifts slowly towards `drift` until the next shot.
 */
export interface Shot {
  at: number;
  move: number;
  pose: ShotPose;
  /** Where the camera has crept to by the start of the next shot (a slow push-in). */
  drift?: ShotPose;
  /** A framing for portrait screens (aspect below PORTRAIT_ASPECT); otherwise fitted. */
  portrait?: ShotPose;
  portraitDrift?: ShotPose;
  /** With reduced motion the camera stands where the drift ends: that is where the action is. */
  stillAtDrift?: boolean;
}

/** A subtitle shown from `at` to `until`. Voice-over can later hang on the same marks. */
export interface Line {
  at: number;
  until: number;
  key: StringKey;
}

/** A named moment the stage, overlay and sound react to, fired once when play passes it. */
export interface Cue<Id extends string = string> {
  at: number;
  id: Id;
}

export interface CutsceneDef<Id extends string = string> {
  id: string;
  duration: number;
  shots: readonly Shot[];
  lines: readonly Line[];
  cues: readonly Cue<Id>[];
  /** Fade in from black; off when the camera glides in from the room (cut with reduced motion). */
  fadeIn?: boolean;
  /**
   * Fade to black at the end; off when the scene hands over to another transition. One that glided
   * in from the room glides back out to it, so with reduced motion it ends in a cut too.
   */
  fadeOut?: boolean;
}

export interface CameraFrame {
  position: Vector3;
  target: Vector3;
  fov: number;
}

/** Screens narrower than this use a shot's `portrait` framing. */
export const PORTRAIT_ASPECT = 0.8;
/** The aspect the shots are composed for. */
const DESIGN_ASPECT = 16 / 9;
const MAX_FOV = 92;
/** Seconds of black on each side of a cut, and at the start and end of the scene. */
export const FADE = 0.45;

export function easeInOut(x: number): number {
  const k = MathUtils.clamp(x, 0, 1);
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
}

function setPose(out: CameraFrame, pose: ShotPose): CameraFrame {
  out.position.set(...pose.position);
  out.target.set(...pose.target);
  out.fov = pose.fov;
  return out;
}

function lerpFrame(out: CameraFrame, a: CameraFrame, b: CameraFrame, k: number): CameraFrame {
  out.position.lerpVectors(a.position, b.position, k);
  out.target.lerpVectors(a.target, b.target, k);
  out.fov = MathUtils.lerp(a.fov, b.fov, k);
  return out;
}

/**
 * Keeps what a shot was composed to show on narrower screens: the horizontal view of a 16:9
 * frame is held by widening the vertical field of view, and past MAX_FOV the camera backs off.
 */
export function fitToAspect(frame: CameraFrame, aspect: number): CameraFrame {
  if (aspect >= DESIGN_ASPECT) return frame;
  const halfH = Math.tan(MathUtils.degToRad(frame.fov) / 2) * DESIGN_ASPECT;
  const wanted = MathUtils.radToDeg(2 * Math.atan(halfH / aspect));
  if (wanted <= MAX_FOV) {
    frame.fov = wanted;
    return frame;
  }
  const back = Math.tan(MathUtils.degToRad(wanted) / 2) / Math.tan(MathUtils.degToRad(MAX_FOV) / 2);
  const dir = frame.position.clone().sub(frame.target);
  frame.position.copy(frame.target).addScaledVector(dir, back);
  frame.fov = MAX_FOV;
  return frame;
}

const scratchA: CameraFrame = { position: new Vector3(), target: new Vector3(), fov: 50 };
const scratchB: CameraFrame = { position: new Vector3(), target: new Vector3(), fov: 50 };

/**
 * Plays a cutscene definition against a clock it is handed (the render loop's frame time):
 * which cues were crossed, which subtitle is up, where the camera is and how dark the screen is.
 * No DOM and no rendering, so the whole timing is tested in Node.
 */
export class CutscenePlayer<Id extends string = string> {
  private t = 0;
  private skipped = false;
  /** Cues at 0 are fired by the first advance, even advance(0); never again. */
  private started = false;

  constructor(
    readonly def: CutsceneDef<Id>,
    /** prefers-reduced-motion: every camera move becomes a cut through black, no drift. */
    private readonly reducedMotion = false,
  ) {}

  get time(): number {
    return this.t;
  }

  get done(): boolean {
    return this.skipped || this.t >= this.def.duration;
  }

  get wasSkipped(): boolean {
    return this.skipped;
  }

  /** Moves the clock on and returns the cues passed, in order. Nothing after the end. */
  advance(dt: number): Id[] {
    if (this.done) return [];
    const from = this.t;
    const first = !this.started;
    this.started = true;
    this.t = Math.min(this.def.duration, this.t + Math.max(0, dt));
    return this.def.cues
      .filter((c) => (first ? c.at >= from : c.at > from) && c.at <= this.t)
      .sort((a, b) => a.at - b.at)
      .map((c) => c.id);
  }

  /** Jumps to a time (tests, debug); cues between are fired like a fast-forward. */
  seek(time: number): Id[] {
    return this.advance(Math.max(0, time - this.t));
  }

  skip(): void {
    this.skipped = true;
  }

  /** The subtitle up now, or null. */
  line(): StringKey | null {
    return this.def.lines.find((l) => this.t >= l.at && this.t < l.until)?.key ?? null;
  }

  /** How far the current subtitle is through its time, 0..1 (for a typewriter reveal). */
  lineProgress(): number {
    const l = this.def.lines.find((x) => this.t >= x.at && this.t < x.until);
    return l ? MathUtils.clamp((this.t - l.at) / (l.until - l.at), 0, 1) : 0;
  }

  /** The current shot's index. */
  shotIndex(): number {
    let i = 0;
    this.def.shots.forEach((s, k) => {
      if (s.at <= this.t) i = k;
    });
    return i;
  }

  private isCut(shot: Shot): boolean {
    return shot.move <= 0 || this.reducedMotion;
  }

  /** Where the camera is now, fitted to the screen aspect. */
  camera(aspect: number, out: CameraFrame): CameraFrame {
    const shots = this.def.shots;
    const i = this.shotIndex();
    const shot = shots[i];
    if (!shot) return out;
    const portrait = aspect < PORTRAIT_ASPECT;
    const settle = this.settled(shot, i, portrait, scratchA);
    const prev = shots[i - 1];
    // A cut switches at the darkest moment of its fade, which is at `at`, so the previous
    // shot holds right up to it; a move starts from wherever the previous shot drifted to.
    if (prev && !this.isCut(shot) && this.t < shot.at + shot.move) {
      const from = this.settled(prev, i - 1, portrait, scratchB, shot.at);
      lerpFrame(out, from, settle, easeInOut((this.t - shot.at) / shot.move));
    } else {
      out.position.copy(settle.position);
      out.target.copy(settle.target);
      out.fov = settle.fov;
    }
    return portrait && shot.portrait ? out : fitToAspect(out, aspect);
  }

  /** The shot's pose at time `when` (default now), including its drift. */
  private settled(
    shot: Shot,
    index: number,
    portrait: boolean,
    out: CameraFrame,
    when = this.t,
  ): CameraFrame {
    const pose = (portrait && shot.portrait) || shot.pose;
    const drift = portrait && shot.portrait ? shot.portraitDrift : shot.drift;
    setPose(out, pose);
    if (!drift) return out;
    if (this.reducedMotion) return shot.stillAtDrift ? setPose(out, drift) : out;
    const next = this.def.shots[index + 1];
    const start = shot.at + (this.isCut(shot) ? 0 : shot.move);
    const end = next ? next.at : this.def.duration;
    const k = end > start ? MathUtils.clamp((when - start) / (end - start), 0, 1) : 0;
    // Linear: a push-in that eased in and out would look like a second, slower move.
    return lerpFrame(out, out, setPose(scratchDrift, drift), k);
  }

  /** Black over the picture, 0..1: fade in at the start, out at the end, through every cut. */
  blackout(): number {
    const t = this.t;
    const fadeIn = this.def.fadeIn !== false || this.reducedMotion;
    let black = fadeIn ? 1 - MathUtils.clamp(t / FADE, 0, 1) : 0;
    const cutsBack = this.reducedMotion && this.def.fadeIn === false;
    if (this.def.fadeOut !== false || cutsBack) {
      black = Math.max(black, 1 - MathUtils.clamp((this.def.duration - t) / FADE, 0, 1));
    }
    this.def.shots.forEach((s, k) => {
      if (k === 0 || !this.isCut(s)) return;
      black = Math.max(black, 1 - MathUtils.clamp(Math.abs(t - s.at) / FADE, 0, 1));
    });
    return black;
  }
}

const scratchDrift: CameraFrame = { position: new Vector3(), target: new Vector3(), fov: 50 };

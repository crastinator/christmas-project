/** WebGL renderer names of CPU rasterisers (no GPU: VMs, CI, blocked drivers). */
const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i;

export function isSoftwareRenderer(rendererName: string): boolean {
  return SOFTWARE_GL.test(rendererName);
}

/**
 * Pixel ratio for the canvas. Software rasterisers are fill-rate bound, so they render at half
 * resolution whatever the profile says.
 */
export function pixelRatioFor(devicePixelRatio: number, software: boolean, max = 1.5): number {
  return software ? 0.5 : Math.min(devicePixelRatio, max);
}

export function rendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = info
    ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
  return typeof name === 'string' ? name : '';
}

/** Graphics profiles (docs/ISTORIJA.md K11, K13; PLAN §9). */
export type QualityLevel = 'low' | 'medium' | 'high';
export const QUALITY_LEVELS: readonly QualityLevel[] = ['low', 'medium', 'high'];

export interface QualityProfile {
  level: QualityLevel;
  maxPixelRatio: number;
  /** Post-processing composer (tone mapping, vignette); off = plain renderer with ACES. */
  postFx: boolean;
  smaa: boolean;
  bloom: boolean;
  vignette: boolean;
  shadows: boolean;
  shadowMapSize: number;
  /** Snow flakes inside the in-game globe. */
  snow: number;
}

export const QUALITY: Record<QualityLevel, QualityProfile> = {
  low: {
    level: 'low',
    maxPixelRatio: 1,
    postFx: false,
    smaa: false,
    bloom: false,
    vignette: false,
    shadows: false,
    shadowMapSize: 1024,
    snow: 1500,
  },
  medium: {
    level: 'medium',
    maxPixelRatio: 1.5,
    postFx: true,
    smaa: true,
    bloom: true,
    vignette: true,
    shadows: true,
    shadowMapSize: 1024,
    snow: 4000,
  },
  high: {
    level: 'high',
    maxPixelRatio: 2,
    postFx: true,
    smaa: true,
    bloom: true,
    vignette: true,
    shadows: true,
    shadowMapSize: 2048,
    snow: 8000,
  },
};

export function isQualityLevel(v: unknown): v is QualityLevel {
  return v === 'low' || v === 'medium' || v === 'high';
}

/**
 * First-run guess before the FPS probe: CPU rendering gets Low, everything else starts at Medium
 * (the target laptop, PLAN §9) and the probe in the menu steps down if needed.
 */
export function initialQuality(software: boolean): QualityLevel {
  return software ? 'low' : 'medium';
}

/** Average FPS from the probe -> the level to keep. Only ever steps down from `current`. */
export function qualityAfterProbe(current: QualityLevel, fps: number): QualityLevel {
  if (fps >= 50) return current;
  if (fps >= 32) return current === 'high' ? 'medium' : current;
  return 'low';
}

/** Collects frame times for a short window and reports the average FPS once. */
export class FpsProbe {
  private elapsed = 0;
  private frames = 0;
  private done = false;

  constructor(
    private readonly seconds: number,
    private readonly onResult: (fps: number) => void,
    /** Frames ignored at the start (shader compile, model upload). */
    private warmup = 30,
  ) {}

  frame(dt: number): void {
    if (this.done) return;
    if (this.warmup > 0) {
      this.warmup--;
      return;
    }
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed >= this.seconds) {
      this.done = true;
      this.onResult(this.frames / this.elapsed);
    }
  }
}

/** Frame time the globe should stay under (45 fps) and the one that allows a step back up. */
const SLOW_FRAME = 1 / 45;
const FAST_FRAME = 1 / 55;
/** Seconds of slow (fast) frames before a step down (up): rare steps, a resize costs a frame. */
const SLOW_SECONDS = 2;
const FAST_SECONDS = 5;
/** Each step up that had to be undone doubles the wait before the next one, up to this. */
const MAX_FAST_SECONDS = 60;
const STEP = 0.85;
const MIN_SCALE = 0.6;
/**
 * The loop clamps frames to this, so a stall (tab switch, a resize, a GC pause) arrives as exactly
 * this long and says nothing about the steady rate. Shorter stalls wash out: `slowFor` restarts
 * as soon as the average recovers.
 */
const HITCH = 0.25;
/**
 * Share of the pixel saving a step down must show in the frame time, else the rate is capped
 * (vsync, power saving) and a lower resolution only blurs.
 */
const MIN_GAIN = 0.5;

/**
 * Dynamic resolution while playing: the quality probe only measures the lighter menu, so a globe
 * that runs slow lowers its pixel ratio a step at a time instead of stuttering.
 */
export class ResolutionGovernor {
  /** Steps below full resolution; the scale is STEP ** level, never under MIN_SCALE. */
  private level = 0;
  private avg = 1 / 60;
  private slowFor = 0;
  private fastFor = 0;
  private upAfter = FAST_SECONDS;
  private lastStepUp = false;
  /** Average frame time and scale when the last step down was taken, to check that it helped. */
  private avgAtStep = 0;
  private scaleAtStep = 1;
  /** Lower resolution did not help: the frame rate is capped, so stop stepping down. */
  private capped = false;

  get scale(): number {
    return Math.max(MIN_SCALE, STEP ** this.level);
  }

  reset(): void {
    this.level = 0;
    this.avg = 1 / 60;
    this.slowFor = 0;
    this.fastFor = 0;
    this.upAfter = FAST_SECONDS;
    this.lastStepUp = false;
    this.avgAtStep = 0;
    this.capped = false;
  }

  /** Feeds one frame time; returns the new scale when it changed, else null. */
  frame(dt: number): number | null {
    if (dt <= 0 || dt >= HITCH) return null;
    this.avg += (dt - this.avg) * 0.1;
    this.slowFor = this.avg > SLOW_FRAME ? this.slowFor + dt : 0;
    this.fastFor = this.avg < FAST_FRAME ? this.fastFor + dt : 0;
    let level = this.level;
    if (this.slowFor >= SLOW_SECONDS && !this.capped) {
      const pixels = (this.scale / this.scaleAtStep) ** 2;
      if (
        level > 0 &&
        this.avgAtStep > 0 &&
        this.avg > this.avgAtStep * (1 - (1 - pixels) * MIN_GAIN)
      ) {
        this.capped = true;
        level--;
      } else if (this.scale > MIN_SCALE) {
        if (this.lastStepUp) this.upAfter = Math.min(this.upAfter * 2, MAX_FAST_SECONDS);
        this.avgAtStep = this.avg;
        this.scaleAtStep = this.scale;
        level++;
      }
    } else if (this.fastFor >= this.upAfter && level > 0) {
      level--;
    }
    if (level === this.level) return null;
    this.lastStepUp = level < this.level;
    if (this.lastStepUp) this.avgAtStep = 0;
    this.level = level;
    this.slowFor = 0;
    this.fastFor = 0;
    return this.scale;
  }
}

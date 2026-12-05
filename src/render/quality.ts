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

import type * as THREE from 'three';
import type { GameView } from './gameView';
import type { PostFx } from './postFx';
import {
  FpsProbe,
  initialQuality,
  pixelRatioFor,
  QUALITY,
  qualityAfterProbe,
  ResolutionGovernor,
  type QualityLevel,
} from './quality';

/**
 * The canvas size, quality profile and pixel ratio: the first-run FPS probe (K11), the player's
 * pick and the in-globe dynamic resolution all go through here.
 */
export class Display {
  private level: QualityLevel;
  private readonly governor = new ResolutionGovernor();
  /** Only on a first run; dropped once it reports or the player picks a profile. */
  private probe: FpsProbe | null = null;

  /**
   * `onProbed` gets the probe's verdict (to store and show it); `onCleared` runs whenever the
   * canvas is resized, so a frozen frame on it must be drawn again.
   */
  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly postFx: PostFx,
    private readonly view: GameView,
    private readonly host: HTMLElement,
    private readonly software: boolean,
    saved: QualityLevel | null,
    onProbed: (level: QualityLevel) => void,
    private readonly onCleared: () => void,
  ) {
    this.level = saved ?? initialQuality(software);
    if (!saved) {
      this.probe = new FpsProbe(2, (fps) => {
        this.probe = null;
        const next = qualityAfterProbe(this.level, fps);
        if (next !== this.level) this.apply(next);
        onProbed(next);
      });
    }
    this.apply(this.level);
  }

  get quality(): QualityLevel {
    return this.level;
  }

  resize(): void {
    this.onCleared();
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.postFx.setSize(w, h);
  }

  /** The player's pick is final: a probe still measuring no longer replaces it. */
  choose(level: QualityLevel): void {
    this.probe = null;
    this.apply(level);
  }

  /** A menu frame for the first-run probe. */
  probeFrame(dt: number): void {
    this.probe?.frame(dt);
  }

  /** Every run, and the room after it, starts sharp; a slow globe steps down again. */
  resetResolution(): void {
    const scale = this.governor.scale;
    this.governor.reset();
    if (scale !== 1) {
      this.applyPixelRatio();
      this.resize();
    }
  }

  /** A frame in the globe: dynamic resolution steps when it has run slow or fast long enough. */
  adaptResolution(rawFrameDt: number): void {
    // Software rasterisers already run at half resolution (and CI must stay deterministic).
    if (!this.software && this.governor.frame(rawFrameDt) !== null) {
      this.applyPixelRatio();
      this.resize();
    }
  }

  private apply(level: QualityLevel): void {
    this.level = level;
    const profile = QUALITY[level];
    this.governor.reset();
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = profile.shadows;
    this.postFx.configure(profile);
    this.view.setQuality(profile);
    this.resize();
  }

  private applyPixelRatio(): void {
    const full = pixelRatioFor(
      window.devicePixelRatio,
      this.software,
      QUALITY[this.level].maxPixelRatio,
    );
    this.renderer.setPixelRatio(full * this.governor.scale);
  }
}

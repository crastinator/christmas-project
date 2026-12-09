import * as THREE from 'three';
import { isoAzimuth } from '../input/iso';
import type { Simulation } from '../sim/simulation';
import { LANDING_TIME, type ElfStep } from './elfMotion';

/** Seconds the landing holds the whole globe before gliding in to the elf. */
const LANDING_HOLD = 0.35;

/**
 * What the in-globe camera frames, over time: it follows the elf, glides in after the fly-in,
 * pulls back while the Grinch shakes the globe (unless the elf was knocked over), adds the
 * player's own zoom and eases round when the view is turned.
 */
export class CameraFraming {
  /** The point the camera looks at. */
  readonly target = new THREE.Vector3();
  /** 0 = gameplay framing on the elf, 1 = the whole globe in view. */
  zoomOut = 0;
  /** Current (eased) camera azimuth; input is mapped relative to it. */
  azimuth = isoAzimuth(0);
  private landingZoom = 0;
  /** The player's own zoom (wheel, pinch, - / =): 0 = on the elf, 1 = the whole globe. */
  private userZoomGoal = 0;
  private userZoom = 0;
  /** 0..1: the camera leaves the shake's wide view to watch the elf fall. */
  private tumbleFocus = 0;
  private tumbleShake = false;
  private camStep = 0;
  private reducedMotion = false;

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
  }

  /** Leaving a run: the player's zoom and the shake framing are forgotten (the turn is kept). */
  reset(): void {
    this.tumbleFocus = 0;
    this.tumbleShake = false;
    this.zoomOut = 0;
    this.landingZoom = 0;
    this.userZoom = 0;
    this.userZoomGoal = 0;
  }

  /** Zooms out (delta > 0) or in, towards the whole globe. */
  zoomBy(delta: number): void {
    if (!Number.isFinite(delta) || delta === 0) return;
    this.userZoomGoal = Math.min(1, Math.max(0, this.userZoomGoal + delta));
  }

  rotate(dir: -1 | 1): void {
    this.camStep += dir;
  }

  /** The landing starts on the whole globe (or, with reduced motion, on the elf at once). */
  beginLanding(): void {
    this.landingZoom = this.reducedMotion ? 0 : 1;
    this.zoomOut = this.landingZoom;
  }

  advance(dt: number, sim: Simulation | null, elf: ElfStep): void {
    const pose = elf.pose;
    if (sim && pose) {
      const follow = 1 - Math.exp(-6 * dt);
      // The camera stays on the ledge while the elf drops into the abyss.
      const goalY = (sim.fall ? sim.fall.fromY : pose.ground) * (1 - this.zoomOut);
      this.target.x += (pose.x * (1 - this.zoomOut) - this.target.x) * follow;
      this.target.y += (goalY - this.target.y) * follow;
      this.target.z += (pose.z * (1 - this.zoomOut) - this.target.z) * follow;
    }
    if (elf.landingAge !== null) {
      const k = Math.min(
        1,
        Math.max(0, (elf.landingAge - LANDING_HOLD) / (LANDING_TIME - LANDING_HOLD)),
      );
      // Reduced motion: no camera glide, the elf's framing from the first frame.
      this.landingZoom = this.reducedMotion ? 0 : 1 - k * k * (3 - 2 * k);
    }
    // A shake pulls the camera back so the whole globe and the Grinch's hands are in view.
    const grinch = sim ? sim.shake.grinch : 0;
    const ease = this.reducedMotion ? 1 : 1 - Math.exp(-10 * dt);
    this.userZoom += (this.userZoomGoal - this.userZoom) * ease;
    // Stay on the elf until the shake is over, or the camera would swing out and back in.
    if (elf.tumbling) this.tumbleShake = true;
    if (!sim || sim.shake.phase === 'idle') this.tumbleShake = false;
    const focusGoal = elf.tumbling || this.tumbleShake ? 1 : 0;
    this.tumbleFocus += (focusGoal - this.tumbleFocus) * (1 - Math.exp(-8 * dt));
    this.zoomOut = Math.max(this.landingZoom, grinch * 0.9 * (1 - this.tumbleFocus), this.userZoom);
    const goal = isoAzimuth(this.camStep);
    this.azimuth += (goal - this.azimuth) * (1 - Math.exp(-12 * dt));
  }
}

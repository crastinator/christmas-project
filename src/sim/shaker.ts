/**
 * The globe's tilt as a damped spring (PLAN §3.13). Stepped in the simulation tick, so the tilt
 * is deterministic; the view only reads it. Pitch tilts around x, roll around z (radians).
 */
const SHAKER_STIFFNESS = 38;
const SHAKER_DAMPING = 3.2;
/** Largest tilt a full-strength kick reaches, radians. */
export const MAX_TILT = 0.22;
const SETTLE_ENERGY = 1e-4;

export class GlobeShaker {
  pitch = 0;
  roll = 0;
  private vPitch = 0;
  private vRoll = 0;
  /** Seconds of a wobble driver left: the Grinch rocks the globe back and forth. */
  private drive = 0;
  private driveTime = 0;
  private driveStrength = 0;
  private driveDir = 0;

  /** Impulse towards a direction (radians around y); strength 0..1. */
  kick(strength: number, dir: number, rock = 0): void {
    const s = Math.max(0, Math.min(1, strength));
    const v = s * MAX_TILT * Math.sqrt(SHAKER_STIFFNESS);
    this.vPitch += Math.cos(dir) * v;
    this.vRoll += Math.sin(dir) * v;
    if (rock > 0) {
      this.drive = rock;
      this.driveTime = 0;
      this.driveStrength = s;
      this.driveDir = dir;
    }
  }

  update(dt: number): void {
    let fp = -SHAKER_STIFFNESS * this.pitch - SHAKER_DAMPING * this.vPitch;
    let fr = -SHAKER_STIFFNESS * this.roll - SHAKER_DAMPING * this.vRoll;
    if (this.drive > 0) {
      this.drive -= dt;
      this.driveTime += dt;
      // Back-and-forth rocking at ~2.2 Hz, the direction turning slowly.
      const a = Math.sin(this.driveTime * 13.8) * this.driveStrength * MAX_TILT * SHAKER_STIFFNESS;
      const d = this.driveDir + this.driveTime * 1.7;
      fp += Math.cos(d) * a;
      fr += Math.sin(d) * a;
    }
    this.vPitch += fp * dt;
    this.vRoll += fr * dt;
    this.pitch += this.vPitch * dt;
    this.roll += this.vRoll * dt;
  }

  /** Kinetic + potential energy of the spring; 0 at rest. */
  get energy(): number {
    return (
      0.5 * (this.vPitch ** 2 + this.vRoll ** 2) +
      0.5 * SHAKER_STIFFNESS * (this.pitch ** 2 + this.roll ** 2)
    );
  }

  get settled(): boolean {
    return this.drive <= 0 && this.energy < SETTLE_ENERGY;
  }

  /** Angular speed, for snow swirl (rad/s). */
  get angularSpeed(): number {
    return Math.hypot(this.vPitch, this.vRoll);
  }
}

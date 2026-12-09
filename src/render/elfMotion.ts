import { DT } from '../core/loop';
import type { Simulation } from '../sim/simulation';
import type { ElfClip } from './kit';

/** Knocked over: seconds to hit the snow, seconds to get back up, how far he leans (rad). */
const TUMBLE_FALL = 0.22;
const TUMBLE_RISE = 0.35;
export const TUMBLE_PITCH = 1.35;
/** Seconds of the landing at the end of the fly-in (docs/ISTORIJA.md K16). */
export const LANDING_TIME = 1.6;
/** Seconds into the landing when the elf touches down (puff, landing clip). */
export const TOUCH_DOWN = 0.55;
/** A hop down a ledge: m/s up at the start and the gravity that brings him down, m/s². */
const HOP_UP = 1.6;
const HOP_GRAVITY = 20;
/** Size of the snow puff where a hop lands (1 = the landing from the fly-in). */
export const HOP_PUFF = 0.45;
/** Metres above the bottom of the ball where a falling elf disappears, so none of him crosses it. */
const ELF_SINK = 0.6;
/** Seconds the elf drops back onto the ledge after a fall. */
const BACK_DROP = 0.3;
/** Seconds the interact gesture plays after an action. */
const INTERACT_TIME = 0.45;

export interface ElfPuff {
  x: number;
  y: number;
  z: number;
  size: number;
}

/** Where and how to draw the elf this frame. */
export interface ElfPose {
  x: number;
  z: number;
  /** Ground under him (a hop included): what the camera follows. */
  ground: number;
  /** Drawn height: the ground plus a landing drop or a tumble's hop. */
  y: number;
  pitch: number;
  yaw: number;
  visible: boolean;
  clip: ElfClip;
  /** Playback speed of the walk and carry clips. */
  walkScale: number;
  /** Snow puffs to start this frame, in order. */
  puffs: ElfPuff[];
}

export interface ElfStep {
  /** null while no run is attached. */
  pose: ElfPose | null;
  /** Seconds into the landing this frame, null when not landing. */
  landingAge: number | null;
  /** Knocked over and not back up yet. */
  tumbling: boolean;
}

const smooth = (k: number): number => k * k * (3 - 2 * k);

/**
 * The elf's presentation over time, from the simulation and its events: the fly-in landing, a
 * tumble from a shake, a fall into the abyss and back, hops down ledges and which clip plays.
 * No three.js objects: GameView applies the pose to the rig.
 */
export class ElfMotion {
  private sim: Simulation | null = null;
  private floor: (x: number, z: number) => number = () => -Infinity;
  private offs: (() => void)[] = [];
  private landing = -1;
  /** The landing puff of this run has been thrown. */
  private landed = true;
  /** Seconds since a shake knocked the elf over (-1 = on his feet). */
  private tumble = -1;
  /** Simulation tick of the fall: the pose follows the sim's time, not the frame clock. */
  private tumbleTick = 0;
  private tumbleTime = 0;
  private tumbleYaw = 0;
  private tumblePuffed = false;
  /** Seconds since the elf was put back after a fall into the abyss (-1 = none). */
  private backFromFall = -1;
  private puffAfterDrop = false;
  /** Metres above the ground while hopping down a ledge, its speed, and the last tick looked at. */
  private hop = 0;
  private hopVel = 0;
  private hopTick = -1;
  /** Seconds left of the interact gesture. */
  private interacting = 0;
  private yaw = 0;

  /** `floor` is the bottom of the ball under (x, z): a falling elf vanishes before it. */
  attach(sim: Simulation, floor: (x: number, z: number) => number): void {
    this.detach();
    this.sim = sim;
    this.floor = floor;
    this.hop = 0;
    this.hopTick = -1;
    this.yaw = 0;
    this.offs.push(
      sim.events.on('interact:done', () => {
        this.interacting = INTERACT_TIME;
      }),
      sim.events.on('player:respawn', (e) => {
        if (e.reason !== 'fell') return;
        this.backFromFall = 0;
      }),
      sim.events.on('player:tumble', (e) => {
        this.tumble = 0;
        this.tumbleTick = sim.clock.tick;
        this.tumbleTime = e.time;
        this.tumbleYaw = Math.atan2(e.dirX, e.dirZ);
        this.tumblePuffed = false;
      }),
    );
  }

  detach(): void {
    for (const off of this.offs.splice(0)) off();
    this.sim = null;
    this.landing = -1;
    this.backFromFall = -1;
    this.tumble = -1;
  }

  /** Starts the landing: the elf drops in from above with a snow puff. */
  beginLanding(): void {
    this.landing = 0;
    this.landed = false;
  }

  advance(dt: number, alpha: number): ElfStep {
    const pose = this.sim ? this.pose(this.sim, dt, alpha) : null;
    let landingAge: number | null = null;
    if (this.landing >= 0) {
      this.landing += dt;
      landingAge = this.landing;
      if (this.landing >= LANDING_TIME) this.landing = -1;
    }
    return { pose, landingAge, tumbling: this.tumble >= 0 };
  }

  private pose(sim: Simulation, dt: number, alpha: number): ElfPose {
    const p = sim.player;
    const x = p.prevX + (p.x - p.prevX) * alpha;
    const z = p.prevZ + (p.z - p.prevZ) * alpha;
    const puffs: ElfPuff[] = [];
    const ground = this.hopY(sim, x, z, dt, puffs) ?? p.prevY + (p.y - p.prevY) * alpha;
    let y = ground;
    if (this.landing >= 0 && this.landing < TOUCH_DOWN) {
      const k = this.landing / TOUCH_DOWN;
      y += (1 - k * k) * 7;
    }
    // Back from the abyss: he drops onto the ledge with a puff of snow.
    if (this.backFromFall >= 0) {
      const k = Math.min(1, this.backFromFall / BACK_DROP);
      y += (1 - k * k) * 2.2;
      if (this.backFromFall === 0) this.puffAfterDrop = true;
      this.backFromFall += dt;
      if (k >= 1) {
        this.backFromFall = -1;
        if (this.puffAfterDrop) puffs.push({ x, y: ground, z, size: 1 });
        this.puffAfterDrop = false;
      }
    }
    const fall = this.tumblePose(sim, alpha);
    y += fall.y;
    const falling = sim.fall;
    // Into the abyss: he tips over and spins as he drops out of sight.
    const drop = falling ? Math.min(1, ((sim.clock.tick - falling.tick + alpha) * DT) / 0.3) : 0;
    const pitch = fall.pitch + (falling ? drop * 0.9 : 0);
    if (falling) this.yaw += dt * 6;
    // The sim lets him drop far below the ball; he is gone once he reaches its bottom.
    const bottom = falling ? this.floor(x, z) : -Infinity;
    const visible = (this.landing < 0 || this.landing > 0.05) && y > bottom + ELF_SINK;
    if (this.landing >= TOUCH_DOWN && !this.landed) {
      this.landed = true;
      puffs.push({ x, y: ground, z, size: 1 });
    }
    if (this.tumble >= 0 && !this.tumblePuffed && this.tumble >= TUMBLE_FALL) {
      this.tumblePuffed = true;
      puffs.push({ x, y: ground, z, size: 1 });
    }
    // Knocked over, the elf faces the way he slides and lands on his belly.
    const yawGoal = this.tumble >= 0 ? this.tumbleYaw : p.facing;
    let diff = yawGoal - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (!falling) this.yaw += diff * (1 - Math.exp(-(this.tumble >= 0 ? 30 : 14) * dt));
    return {
      x,
      z,
      ground,
      y,
      pitch,
      yaw: this.yaw,
      visible,
      clip: this.clip(sim, dt, falling !== null),
      walkScale: Math.max(0.6, p.speed / 2.6),
      puffs,
    };
  }

  private clip(sim: Simulation, dt: number, falling: boolean): ElfClip {
    const carrying = sim.goals?.carrying() ?? false;
    let next: ElfClip =
      sim.player.speed > 0.2 ? (carrying ? 'carry' : 'walk') : carrying ? 'carry_idle' : 'idle';
    this.interacting = Math.max(0, this.interacting - dt);
    if (this.interacting > 0 && !carrying) next = 'interact';
    if (this.landing >= TOUCH_DOWN && this.landing < 1.1) next = 'land';
    if (falling) next = 'idle';
    if (this.backFromFall >= 0) next = 'land';
    if (this.tumble >= 0) next = this.tumble > this.tumbleTime - TUMBLE_RISE ? 'land' : 'idle';
    return next;
  }

  /**
   * Hopping down a ledge (globe 3) the sim drops the elf a whole level in one tick; the view
   * turns that into a short hop: a little up, then down with gravity, a puff where he lands.
   * Returns the drawn height while hopping, else null.
   */
  private hopY(sim: Simulation, x: number, z: number, dt: number, puffs: ElfPuff[]): number | null {
    const p = sim.player;
    if (sim.clock.tick !== this.hopTick) {
      this.hopTick = sim.clock.tick;
      const drop = p.prevY - p.y;
      // A teleport (respawn, „Grįžti prie laužo“) moves far in one tick: no hop then.
      const walked = Math.hypot(p.x - p.prevX, p.z - p.prevZ) < 0.2;
      if (!sim.fall && walked && drop > 0.3 && this.backFromFall < 0) {
        this.hop = drop;
        this.hopVel = HOP_UP;
      }
    }
    if (this.hop <= 0) return null;
    this.hop += this.hopVel * dt;
    this.hopVel -= HOP_GRAVITY * dt;
    if (this.hop <= 0) {
      this.hop = 0;
      puffs.push({ x, y: p.y, z, size: HOP_PUFF });
      return null;
    }
    return p.y + this.hop;
  }

  /** The tumble's pose: a hop and a pitch onto the belly, lying still, then back up. */
  private tumblePose(sim: Simulation, alpha: number): { y: number; pitch: number } {
    if (this.tumble < 0) return { y: 0, pitch: 0 };
    this.tumble = Math.max(0, (sim.clock.tick - this.tumbleTick + alpha) * DT);
    const t = this.tumble;
    const end = this.tumbleTime + 0.1;
    if (t >= end) {
      this.tumble = -1;
      return { y: 0, pitch: 0 };
    }
    let pitch: number;
    if (t < TUMBLE_FALL) pitch = TUMBLE_PITCH * smooth(t / TUMBLE_FALL);
    else if (t < this.tumbleTime - TUMBLE_RISE) pitch = TUMBLE_PITCH;
    else
      pitch =
        TUMBLE_PITCH *
        (1 - smooth(Math.min(1, (t - (this.tumbleTime - TUMBLE_RISE)) / TUMBLE_RISE)));
    const y = t < TUMBLE_FALL ? Math.sin((Math.PI * t) / TUMBLE_FALL) * 0.25 : 0;
    return { y, pitch };
  }
}

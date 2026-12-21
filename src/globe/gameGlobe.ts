import * as THREE from 'three';
import { createRng, type Rng } from '../core/rng';
import { t, type StringKey } from '../i18n';
import { hingeAtBase, isMesh, type Kit } from '../render/kit';
import { PALETTE } from '../render/palette';
import { softDotTexture } from '../render/softDot';
import { createGlassDome, type GlassUniforms } from './glass';
import { paintNamePlate } from './namePlate';

/**
 * A real snow globe: the ball's centre is above the ground, which is a slice through the lower
 * part of the sphere; under it the snow fills the bowl down to the pedestal collar.
 */
const DOME_RISE = 0.38;
/** Where the pedestal holds the ball, as cos of the angle from the top (-1 = the very bottom). */
const COLLAR_COS = -0.82;
const GROUND_MARGIN = 0.6;
/** Where the hands hold the ball: radians above its equator. */
const HAND_GRIP = 0.45;
// Shorter outer fingers curl further to meet the curved glass.
const GRIP_CURL = [0.38, 0.29, 0.26, 0.35] as const;
/** Pedestal model: collar radius and height in model units (art/blender/kit.py). */
const PEDESTAL_COLLAR = 0.86;
const PEDESTAL_TOP = 0.66;
const PEDESTAL_SINK = 0.55;

export interface GlobeShape {
  groundRadius: number;
  domeRadius: number;
  /** World y of the dome centre. */
  domeY: number;
  /** World y and radius where the ball sits in the pedestal collar. */
  collarY: number;
  collarRadius: number;
}

export function globeShape(gridRadius: number): GlobeShape {
  const groundRadius = gridRadius + GROUND_MARGIN;
  const domeY = groundRadius * DOME_RISE;
  const domeRadius = Math.hypot(groundRadius, domeY);
  return {
    groundRadius,
    domeRadius,
    domeY,
    collarY: domeY + domeRadius * COLLAR_COS,
    collarRadius: domeRadius * Math.sqrt(1 - COLLAR_COS ** 2),
  };
}

/** What the level keeps between itself and the inside of the glass, metres. */
const BOWL_INSET = 0.15;

/**
 * The lowest point inside the ball above (x, z): the glass bowl, or the cap at the pedestal
 * collar under its middle. A level that digs below the ground (the abyss of globe 3) must stop
 * here, or its cliffs would come out through the glass and the stand.
 */
export function bowlFloor(shape: GlobeShape, x: number, z: number): number {
  const r = shape.domeRadius - BOWL_INSET;
  const d2 = r * r - x * x - z * z;
  if (d2 <= 0) return shape.domeY;
  return Math.max(shape.collarY + BOWL_INSET, shape.domeY - Math.sqrt(d2));
}

/** Radius of the inside of the ball at height y (0 at and beyond its top and bottom). */
export function bowlRadius(shape: GlobeShape, y: number): number {
  const r = shape.domeRadius - BOWL_INSET;
  return Math.sqrt(Math.max(0, r * r - (y - shape.domeY) ** 2));
}

interface Flake {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fall: number;
  phase: number;
}

/** Fade the far shell in as the camera reaches the shake's wide framing. */
const GLASS_INNER_FROM = 0.8;
const GLASS_INNER_TO = 0.9;
const GLASS_SHAKE_FADE_IN = 0.25;

/**
 * The in-game snow globe around the level (PLAN §3.13): glass dome, the wooden pedestal with the
 * brass name plate, the snow inside, the dark room behind the glass, and the Grinch's hands that
 * grab it during a shake. Presentation only; the tilt comes from the simulation's GlobeShaker.
 */
export class GameGlobe {
  /** Tilts with the shaker; the level goes in `content`. */
  readonly tilt = new THREE.Group();
  readonly content = new THREE.Group();
  readonly shape: GlobeShape;
  private readonly glass: GlassUniforms;
  private readonly glassInner: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly snow: THREE.Points;
  private readonly flakes: Flake[] = [];
  private readonly rng: Rng;
  private readonly hands: THREE.Group[] = [];
  private readonly fingers: THREE.Group[][] = [];
  private handIn = 0;
  private shakeGlareTime: number | null = null;
  private swirl = 0;
  private time = 0;
  private reducedMotion = false;
  /** Everything but the level is hidden (the elf is inside a place of its own, the cave's hall). */
  private hidden = false;

  constructor(
    kit: Kit,
    gridRadius: number,
    name: StringKey,
    snowCount: number,
    readonly background: THREE.Texture = roomBackdrop(),
    abyss = 0,
  ) {
    this.shape = globeShape(gridRadius);
    const { domeRadius, domeY, collarY, collarRadius } = this.shape;
    this.rng = createRng(0x5a0b).fork('fx');
    this.tilt.add(this.content);

    // The snow filling the bottom of the ball, under the level: it follows the glass down to
    // the collar, so the globe reads as a whole sphere, not a dome on a plate.
    const inset = domeRadius - 0.06;
    const from = Math.asin(Math.min(1, domeY / inset));
    const to = Math.asin(-COLLAR_COS);
    const bowl = [new THREE.Vector2(0, collarY)];
    for (let k = 12; k >= 0; k--) {
      // Angle below the centre's horizon: from the collar up to the ground's edge.
      const a = from + (to - from) * (k / 12);
      bowl.push(new THREE.Vector2(inset * Math.cos(a), domeY - inset * Math.sin(a)));
    }
    // A solid cap at floor height would cover the abyss.
    if (abyss === 0) bowl.push(new THREE.Vector2(0, -0.02));
    const skirt = new THREE.Mesh(
      new THREE.LatheGeometry(bowl, 72),
      new THREE.MeshStandardMaterial({
        color: abyss > 0 ? PALETTE.rockCold : PALETTE.snowAlt,
        roughness: 0.95,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
    );
    skirt.receiveShadow = true;
    this.tilt.add(skirt);

    const pedestal = kit.clone('Pedestal');
    const s = (collarRadius + 0.25) / PEDESTAL_COLLAR;
    pedestal.scale.setScalar(s);
    pedestal.position.y = collarY - PEDESTAL_TOP * s + PEDESTAL_SINK;
    const plate = pedestal.getObjectByName('Pedestal_Plate');
    if (plate && isMesh(plate)) paintNamePlate(plate, t(name));
    // Below the snow floor, outside the moon's shadow frustum: shadow casting would only cost calls.
    pedestal.traverse((o) => {
      o.castShadow = false;
    });
    this.tilt.add(pedestal);

    const dome = createGlassDome(domeRadius, 0xdbe8f7, 64, Math.acos(COLLAR_COS));
    dome.group.position.y = domeY;
    this.glass = dome.uniforms;
    this.glassInner = dome.inner;
    this.tilt.add(dome.group);

    for (let i = 0; i < 2; i++) {
      // One mesh for the palm and thumb, one per moving finger (PLAN §9).
      const hand = kit.compact('Grinch_Hand', ['Finger_1', 'Finger_2', 'Finger_3', 'Finger_4']);
      hand.traverse((o) => {
        o.castShadow = false;
      });
      hand.scale.setScalar(4.2);
      // Mirror the left grip so both thumbs face the camera.
      if (i === 0) hand.scale.x *= -1;
      hand.visible = false;
      hand.updateMatrixWorld(true);
      // Knuckle hinges: the fingers curl around the glass, not about their own middle.
      const fingers: THREE.Group[] = [];
      for (let f = 1; f <= 4; f++) {
        const finger = hand.getObjectByName(`Finger_${f}`);
        if (finger) fingers.push(hingeAtBase(finger));
      }
      this.fingers.push(fingers);
      this.hands.push(hand);
      this.tilt.add(hand);
    }

    const count = snowCount;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const f: Flake = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0, phase: 0 };
      this.respawn(f, true);
      this.flakes.push(f);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.snow = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 3.2,
        sizeAttenuation: false,
        map: softDotTexture(),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 5;
    this.tilt.add(this.snow);
    this.writeFlakes();
  }

  /** Hides the glass, the snow, the pedestal and the hands: only the level is left. */
  setHidden(on: boolean): void {
    if (on === this.hidden) return;
    this.hidden = on;
    for (const child of this.tilt.children) {
      if (child !== this.content && !this.hands.some((h) => h === child)) child.visible = !on;
    }
  }

  /** Zoom is 0 on the elf and 1 for the whole globe; shakePresence is 0 outside an active shake. */
  setGlare(zoom: number, shakePresence: number, dt: number): void {
    this.glass.uSpec.value = 0.12 + 0.88 * zoom;
    this.shakeGlareTime =
      shakePresence <= 0 ? null : this.shakeGlareTime === null ? 0 : this.shakeGlareTime + dt;
    // The camera is already wide on the kick frame; ease the shell in independently of zoom.
    const fade =
      THREE.MathUtils.smoothstep(zoom, GLASS_INNER_FROM, GLASS_INNER_TO) *
      THREE.MathUtils.smoothstep(this.shakeGlareTime ?? 0, 0, GLASS_SHAKE_FADE_IN) *
      THREE.MathUtils.smoothstep(shakePresence, 0.05, 0.35);
    this.glassInner.visible = fade > 0;
    (this.glassInner.material.uniforms as GlassUniforms).uFade.value = fade;
  }

  /** 0..1: a rule's shot is on. The glass thins out, so its reflections do not lie over the shot. */
  setClear(k: number): void {
    this.glass.uOpacity.value = 1 - 0.85 * k;
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
  }

  /** Pixel ratio of the canvas, so flakes keep their size on dense screens. */

  /**
   * pitch/roll: shaker tilt; shake: 0..1 how hard the globe is being shaken right now;
   * grinch: 0..1 how present the Grinch is (hands, green tint); azimuth: camera azimuth.
   */
  update(
    dt: number,
    pitch: number,
    roll: number,
    shake: number,
    grinch: number,
    azimuth: number,
  ): void {
    this.time += dt;
    const k = this.reducedMotion ? 0.35 : 1;
    this.tilt.rotation.set(pitch * k, 0, roll * k);
    this.glass.uGrinch.value = grinch;
    if (shake > 0.05) this.swirl = Math.min(1, this.swirl + shake * dt * 4);
    else this.swirl = Math.max(0, this.swirl - dt * 0.5);
    this.updateHands(dt, grinch, azimuth);
    this.stepSnow(dt, shake);
  }

  private updateHands(dt: number, grinch: number, azimuth: number): void {
    this.handIn += (grinch - this.handIn) * (1 - Math.exp(-5 * dt));
    const show = this.handIn > 0.01 && !this.hidden;
    const { domeRadius, domeY } = this.shape;
    // Camera right on the ground plane: the hands hold the ball at the left and right of the screen.
    const rx = Math.cos(azimuth);
    const rz = -Math.sin(azimuth);
    this.hands.forEach((hand, i) => {
      hand.visible = show;
      if (!show) return;
      const side = i === 0 ? -1 : 1;
      // A little above the ball's equator, palm on the glass; they slide in from off screen.
      const grip = HAND_GRIP + Math.sin(this.time * 9 + i) * 0.02 * this.handIn;
      const out = domeRadius + 0.95 + (1 - this.handIn) * 14;
      hand.position.set(
        side * rx * out * Math.cos(grip),
        domeY + domeRadius * Math.sin(grip),
        side * rz * out * Math.cos(grip),
      );
      // Palm (+z of the model) towards the ball's centre, fingers (+y) along the glass and over it.
      hand.rotation.set(0, 0, 0);
      hand.rotateY(azimuth + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
      hand.rotateX(grip - 0.1);
      this.fingers[i]?.forEach((finger, f) => {
        const curl = GRIP_CURL[f] ?? 0.3;
        finger.rotation.x = 0.1 + (curl - 0.1) * this.handIn + Math.sin(this.time * 7 + f) * 0.025;
      });
    });
  }

  private respawn(f: Flake, anywhere: boolean): void {
    const { groundRadius, domeRadius, domeY } = this.shape;
    const r = Math.sqrt(this.rng.next()) * groundRadius * 0.95;
    const a = this.rng.range(0, Math.PI * 2);
    f.x = Math.cos(a) * r;
    f.z = Math.sin(a) * r;
    const top = domeY + Math.sqrt(Math.max(0, domeRadius ** 2 - r * r)) - 0.3;
    f.y = anywhere ? this.rng.range(0, top) : top;
    f.vx = f.vy = f.vz = 0;
    f.fall = this.rng.range(0.35, 0.9);
    f.phase = this.rng.range(0, Math.PI * 2);
  }

  private stepSnow(dt: number, shake: number): void {
    const { domeRadius, domeY } = this.shape;
    const swirl = this.swirl;
    const lift = shake * 26;
    const attr = this.snow.geometry.getAttribute('position') as THREE.BufferAttribute;
    const out = attr.array as Float32Array;
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i] as Flake;
      if (swirl > 0.01) {
        // A vortex around the globe's axis that lifts the snow off the ground.
        const r = Math.hypot(f.x, f.z) + 0.5;
        const tang = (swirl * 5) / Math.sqrt(r);
        f.vx += (-f.z / r) * tang * dt * 6 - f.x * 0.05 * swirl * dt;
        f.vz += (f.x / r) * tang * dt * 6 - f.z * 0.05 * swirl * dt;
        if (f.y < 1.2 && shake > 0.1) f.vy += lift * dt * this.rng.range(0.4, 1.2);
      }
      const drag = 1 - Math.min(1, dt * (swirl > 0.01 ? 1.2 : 3));
      f.vx *= drag;
      f.vz *= drag;
      f.vy = f.vy * drag - (1 - drag) * f.fall;
      const sway = Math.sin(this.time * 0.9 + f.phase) * 0.15;
      f.x += (f.vx + sway) * dt;
      f.y += (f.vy - f.fall * (1 - swirl)) * dt;
      f.z += f.vz * dt;
      const dy = f.y - domeY;
      if (f.x * f.x + dy * dy + f.z * f.z > (domeRadius - 0.3) ** 2) {
        const len = Math.sqrt(f.x * f.x + dy * dy + f.z * f.z);
        const s = (domeRadius - 0.35) / len;
        f.x *= s;
        f.z *= s;
        f.y = domeY + dy * s;
        f.vx *= -0.3;
        f.vz *= -0.3;
        f.vy *= -0.3;
      }
      if (f.y < 0.02) {
        if (swirl > 0.2) {
          f.y = 0.02;
          f.vy = Math.abs(f.vy) * 0.5;
        } else this.respawn(f, false);
      }
      // Written here rather than in a second pass over all flakes.
      out[i * 3] = f.x;
      out[i * 3 + 1] = f.y;
      out[i * 3 + 2] = f.z;
    }
    attr.needsUpdate = true;
  }

  /** Quality change on a globe already built: more or fewer flakes, the rest keep falling. */
  setSnowCount(count: number): void {
    const n = Math.max(0, Math.floor(count));
    if (n === this.flakes.length) return;
    if (n < this.flakes.length) this.flakes.length = n;
    while (this.flakes.length < n) {
      const f: Flake = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0, phase: 0 };
      this.respawn(f, true);
      this.flakes.push(f);
    }
    const old = this.snow.geometry;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.snow.geometry = geo;
    old.dispose();
    this.writeFlakes();
  }

  get snowCount(): number {
    return this.flakes.length;
  }

  private writeFlakes(): void {
    const attr = this.snow.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    this.flakes.forEach((f, i) => {
      arr[i * 3] = f.x;
      arr[i * 3 + 1] = f.y;
      arr[i * 3 + 2] = f.z;
    });
    attr.needsUpdate = true;
  }
}

/**
 * The study behind the glass, out of focus: dark warm wood, the fire's glow low on one side,
 * the frosty window high on the other, and soft bokeh from the tree lights.
 */
function roomBackdrop(): THREE.Texture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#141a2c');
    base.addColorStop(0.55, '#1d1620');
    base.addColorStop(1, '#2a1812');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const glow = (x: number, y: number, r: number, color: string): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    glow(w * 0.1, h * 0.95, w * 0.55, 'rgba(255,120,50,0.45)');
    glow(w * 0.85, h * 0.12, w * 0.4, 'rgba(120,150,220,0.28)');
    const rng = createRng(0xb0ce).fork('bokeh');
    for (let i = 0; i < 26; i++) {
      const warm = rng.chance(0.75);
      const x = rng.range(0, w);
      const y = rng.range(h * 0.1, h);
      const r = rng.range(8, 26);
      ctx.globalAlpha = rng.range(0.08, 0.22);
      ctx.fillStyle = warm ? (rng.chance(0.3) ? '#ff6a5a' : '#ffc874') : '#9db4d3';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

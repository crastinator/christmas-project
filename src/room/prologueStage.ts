import * as THREE from 'three';
import { P } from '../cutscene/prologue';
import { createRng } from '../core/rng';
import type { GlobeView } from '../globe/globeView';
import { disposeTree, markShared } from '../render/dispose';
import { hingeAtBase, isMesh, type ElfModel, type ElfRig, type Kit } from '../render/kit';
import { PALETTE } from '../render/palette';

const { clamp, smoothstep, lerp } = THREE.MathUtils;

/** Where Šiaudinukas stands: the front of the sill between the first and second globe. */
const ELF_SPOT = new THREE.Vector3(-0.48, 1.0, -1.93);
/** The elf in the room is a little straw figure beside the globes, metres tall. */
const ELF_HEIGHT = 0.16;
/** Where the hand closes on the star: on the line from the first shot's camera to the star. */
const HAND_DEPTH = -5.6;
const HAND_SCALE = 0.8;
/** The hand leans in from the lower right: its fingers point up and to the left. */
const HAND_TILT = 0.55;
/** From the fist's centre to the palm's, metres along the fingers. */
const FIST_REACH = 0.22;
/** Where the reach starts and the recoil ends, metres along the fingers (below the frame). */
const HAND_OFF = 3.4;
/** A warm light through the window while the star burns; it goes out with the star. */
const STARLIGHT = 2.4;
/** The star's halo, metres across at the star's distance. */
const STAR_GLOW = 4.2;
/** Seen against the burning star, the hand is a dark green silhouette. */
const HAND_COLOR = 0x23391a;

/** 0..1 for t between a and b, smoothed. */
function phase(t: number, a: number, b: number): number {
  return smoothstep(t, a, b);
}

interface Flying {
  mesh: THREE.Object3D;
  /** Where it hangs after the burst. */
  hover: THREE.Vector3;
  globe: number;
  /** Seconds of delay inside its flock. */
  lag: number;
  spin: THREE.Vector3;
}

/**
 * The prologue's props in Santa's study (src/cutscene/prologue.ts): the burning star, the
 * Grinch's hand that crushes it, the twelve shards flying in through the window into the four
 * globes, and Šiaudinukas on the sill. Everything is a function of the cutscene time, so a skip
 * or a seek lands on a consistent picture; `dispose` leaves the room as it was.
 */
export class PrologueStage {
  private readonly root = new THREE.Group();
  private readonly star = new THREE.Group();
  private readonly starCore: THREE.Mesh;
  private readonly starGlow: THREE.Sprite;
  private readonly flash: THREE.Sprite;
  private readonly cracks: THREE.LineSegments;
  private readonly starlight: THREE.PointLight;
  private readonly hand: THREE.Group;
  private readonly fingers: THREE.Group[] = [];
  private readonly handAt: THREE.Vector3;
  private readonly shards: Flying[] = [];
  private readonly elf: ElfRig;
  private readonly elfLift = new THREE.Group();
  private readonly globeBase: THREE.Vector3[];
  private elfClip: 'idle' | 'interact' = 'idle';
  private time = 0;

  constructor(
    private readonly scene: THREE.Scene,
    kit: Kit,
    elfModel: ElfModel,
    private readonly globes: readonly GlobeView[],
    private readonly starPlace: THREE.Vector3,
    /** Where the first shot's camera stands, to put the hand between it and the star. */
    camera: THREE.Vector3,
  ) {
    this.root.name = 'Prologue';
    scene.add(this.root);

    // The Guiding Star, whole and burning.
    const outline: THREE.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 === 0 ? 0.75 : 0.32;
      outline.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    this.starCore = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape(outline)),
      new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, depthWrite: false }),
    );
    this.starGlow = glowSprite(PALETTE.shard, STAR_GLOW, 0.95);
    this.flash = glowSprite(0xffffff, 12, 0);
    this.flash.visible = false;
    // Dark cracks spreading over the star before it bursts.
    const rng = createRng(0x23).fork('prologue-cracks');
    const crack: number[] = [];
    for (let i = 0; i < 7; i++) {
      let x = 0;
      let y = 0;
      const a = (i / 7) * Math.PI * 2 + rng.range(-0.3, 0.3);
      for (let k = 0; k < 3; k++) {
        const r = 0.18 + k * 0.17;
        const nx = Math.cos(a + rng.range(-0.35, 0.35)) * r;
        const ny = Math.sin(a + rng.range(-0.35, 0.35)) * r;
        crack.push(x, y, 0.01, nx, ny, 0.01);
        x = nx;
        y = ny;
      }
    }
    const crackGeo = new THREE.BufferGeometry();
    crackGeo.setAttribute('position', new THREE.Float32BufferAttribute(crack, 3));
    this.cracks = new THREE.LineSegments(
      crackGeo,
      new THREE.LineBasicMaterial({ color: 0x3a2a10, transparent: true, opacity: 0 }),
    );
    this.star.add(this.starGlow, this.starCore, this.cracks);
    this.star.position.copy(starPlace).setZ(starPlace.z + 0.05);
    this.flash.position.copy(this.star.position);
    this.root.add(this.star, this.flash);

    this.starlight = new THREE.PointLight(0xffe2a8, STARLIGHT, 0, 2);
    this.starlight.position.set(0, 2.1, -3.2);
    this.root.add(this.starlight);

    // The Grinch's hand rising outside the window between the camera and the star.
    const k = (HAND_DEPTH - camera.z) / (starPlace.z - camera.z);
    this.handAt = camera.clone().lerp(starPlace, k);
    this.hand = kit.compact('Grinch_Hand', ['Finger_1', 'Finger_2', 'Finger_3', 'Finger_4']);
    this.hand.scale.setScalar(HAND_SCALE);
    const silhouette = new THREE.MeshStandardMaterial({
      color: HAND_COLOR,
      emissive: 0x0b1606,
      roughness: 1,
      flatShading: true,
    });
    this.hand.traverse((o) => {
      if (isMesh(o)) {
        o.material = silhouette;
        o.castShadow = false;
      }
    });
    // The back of the hand to the room: it reaches for the star, not for us.
    this.hand.rotation.y = Math.PI;
    this.hand.updateMatrixWorld(true);
    for (let f = 1; f <= 4; f++) {
      const finger = this.hand.getObjectByName(`Finger_${f}`);
      if (finger) this.fingers.push(hingeAtBase(finger));
    }
    this.hand.visible = false;
    this.root.add(this.hand);

    // Twelve shards, three for each globe.
    const shardRng = createRng(0x12).fork('prologue-shards');
    for (let i = 0; i < 12; i++) {
      const mesh = kit.clone('Shard');
      mesh.add(glowSprite(PALETTE.shard, 1.6, 0.7));
      mesh.visible = false;
      const a = (i / 12) * Math.PI * 2 + shardRng.range(-0.2, 0.2);
      const r = shardRng.range(0.9, 1.8);
      this.shards.push({
        mesh,
        hover: new THREE.Vector3(
          starPlace.x + Math.cos(a) * r * 1.3,
          starPlace.y + Math.sin(a) * r,
          starPlace.z + shardRng.range(0.5, 2.5),
        ),
        globe: Math.floor(i / 3),
        lag: (i % 3) * 0.16,
        spin: new THREE.Vector3(shardRng.range(1, 3), shardRng.range(2, 5), shardRng.range(0, 2)),
      });
      this.root.add(mesh);
    }

    // Šiaudinukas, scaled down to a straw figure on the sill, facing the room.
    this.elf = elfModel.create();
    const box = new THREE.Box3().setFromObject(this.elf.root);
    const height = Math.max(1e-3, box.max.y - box.min.y);
    this.elf.root.scale.setScalar(ELF_HEIGHT / height);
    this.elf.root.position.y = (-box.min.y * ELF_HEIGHT) / height;
    this.elfLift.add(this.elf.root);
    this.elfLift.position.copy(ELF_SPOT);
    this.elfLift.rotation.y = -0.35;
    this.root.add(this.elfLift);
    this.elf.actions.idle.play();

    this.globeBase = globes.map((g) => g.root.position.clone());
  }

  /** Poses everything at cutscene time `t`; `dt` only runs the elf's animation mixer. */
  update(t: number, dt: number): void {
    this.time = t;
    this.updateStar(t);
    this.updateHand(t);
    this.updateShards(t);
    this.updateGlobes(t);
    this.updateElf(t, dt);
  }

  private updateStar(t: number): void {
    const crack = phase(t, P.crack, P.shatter);
    const whole = t < P.shatter;
    this.star.visible = whole;
    // A slow breath while it burns; a nervous flicker once it cracks.
    const breath = 1 + Math.sin(t * 2.2) * 0.04;
    const flicker = crack > 0 ? 1 + Math.sin(t * 47) * 0.25 * crack : 1;
    this.starGlow.material.opacity = 0.9 * flicker;
    this.starGlow.scale.setScalar(STAR_GLOW * breath * (1 + crack * 0.3));
    (this.cracks.material as THREE.LineBasicMaterial).opacity = crack;
    this.star.scale.setScalar(1 + crack * 0.08);
    // The burst: a white flash that fades.
    const since = t - P.shatter;
    this.flash.visible = since >= 0 && since < 1.2;
    this.flash.material.opacity = since >= 0 ? Math.max(0, 1 - since / 1.2) : 0;
    this.flash.scale.setScalar(12 * (1 + Math.max(0, since) * 0.8));
    // The room loses the star's light with it.
    this.starlight.intensity = whole ? STARLIGHT * (0.85 + 0.15 * breath) * flicker : 0;
  }

  private updateHand(t: number): void {
    const rise = phase(t, P.handRise, P.handGrab);
    const away = phase(t, P.handAway, P.handGone);
    this.hand.visible = t >= P.handRise && t < P.handGone;
    if (!this.hand.visible) return;
    // Along the fingers: from below the frame up to the star, closing over it, and back down.
    const dx = -Math.sin(HAND_TILT);
    const dy = Math.cos(HAND_TILT);
    const along = -FIST_REACH - HAND_OFF * (1 - rise) - HAND_OFF * away;
    this.hand.position.set(this.handAt.x + dx * along, this.handAt.y + dy * along, HAND_DEPTH);
    // Mirrored by the turn to show its back, so the tilt is negative here.
    this.hand.rotation.z = -HAND_TILT - (1 - rise) * 0.12 + away * 0.25;
    this.hand.rotation.x = -0.1;
    const close = phase(t, P.handGrab - 0.5, P.crack);
    const open = phase(t, P.shatter, P.shatter + 0.25);
    this.fingers.forEach((f, i) => {
      // Clawed while it reaches, a fist round the star, flung open by the burst.
      f.rotation.x = 0.45 + 1.0 * close * (1 - open) - 0.6 * open + Math.sin(t * 9 + i) * 0.04;
    });
  }

  private updateShards(t: number): void {
    const since = t - P.shatter;
    for (const s of this.shards) {
      const hit = P.globeHits[s.globe] ?? P.globeHits[0] ?? 14;
      const start = P.shardsFly + s.globe * 0.4 + s.lag;
      const end = hit + s.lag * 0.5;
      const g = this.globes[s.globe];
      s.mesh.visible = since >= 0 && t < end && g !== undefined;
      if (!s.mesh.visible || !g) continue;
      const out = smoothstep(since, 0, 0.9);
      if (t < start) {
        s.mesh.position.lerpVectors(this.starPlace, s.hover, out);
        s.mesh.position.y += Math.sin(t * 2 + s.lag * 9) * 0.08;
        s.mesh.scale.setScalar(0.5 + out * 0.2);
      } else {
        const k = clamp((t - start) / (end - start), 0, 1);
        const u = k * k * (3 - 2 * k);
        const target = g.center();
        // In through the window, curving down to the globe.
        const via = new THREE.Vector3(target.x * 0.6, 2.05, -3.2);
        bezier(s.hover, via, target, u, s.mesh.position);
        s.mesh.scale.setScalar(lerp(0.7, 0.05, smoothstep(k, 0.2, 1)));
      }
      s.mesh.rotation.set(t * s.spin.x, t * s.spin.y, t * s.spin.z);
    }
  }

  private updateGlobes(t: number): void {
    this.globes.forEach((g, i) => {
      const hit = P.globeHits[i];
      const base = this.globeBase[i];
      if (hit === undefined || !base) return;
      const since = t - hit;
      g.setHighlighted(since >= 0 && since < 0.9);
      // The glass rattles on the sill when its shards go in.
      const shake = since >= 0 && since < 0.5 ? (1 - since / 0.5) * 0.008 : 0;
      g.root.position.set(
        base.x + Math.sin(t * 90 + i) * shake,
        base.y,
        base.z + Math.cos(t * 70 + i) * shake,
      );
    });
  }

  private updateElf(t: number, dt: number): void {
    const clip = t >= P.lantern && t < P.jump ? 'interact' : 'idle';
    if (clip !== this.elfClip) {
      const from = this.elf.actions[this.elfClip];
      const to = this.elf.actions[clip];
      to.reset().play();
      from.crossFadeTo(to, 0.25, false);
      this.elfClip = clip;
    }
    this.elf.mixer.update(dt);
    // The lantern brightens when he takes it up.
    const lamp = phase(t, P.lantern, P.lantern + 1);
    if (this.elf.lantern) this.elf.lantern.emissiveIntensity = 1 + lamp * 3;
    // The jump: an arc onto the first globe, shrinking into the glass.
    const g = this.globes[0];
    const k = clamp((t - P.jump) / (P.jumpEnd - P.jump), 0, 1);
    this.elfLift.visible = k < 1;
    if (k <= 0 || !g) {
      this.elfLift.position.copy(ELF_SPOT);
      this.elfLift.scale.setScalar(1);
      return;
    }
    const top = g.center();
    bezier(
      ELF_SPOT,
      new THREE.Vector3(ELF_SPOT.x - 0.05, top.y + 0.3, -1.95),
      top,
      k,
      this.elfLift.position,
    );
    this.elfLift.scale.setScalar(1 - smoothstep(k, 0.55, 1));
    this.elfLift.rotation.y = -0.35 - k * 2.4;
  }

  /** Time of the last update, for tests. */
  get at(): number {
    return this.time;
  }

  /** Removes every prop and puts the globes back where they stood. */
  dispose(): void {
    this.globes.forEach((g, i) => {
      g.setHighlighted(false);
      const base = this.globeBase[i];
      if (base) g.root.position.copy(base);
    });
    this.elf.mixer.stopAllAction();
    this.root.removeFromParent();
    disposeTree(this.root);
    this.scene.remove(this.root);
  }
}

let glowMap: THREE.DataTexture | null = null;

/** A smooth halo: bright core, long soft falloff (the snow's soft dot is too small and hard). */
function glowTexture(): THREE.DataTexture {
  if (glowMap) return glowMap;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = d >= 1 ? 0 : Math.exp(-d * d * 7) * 0.85 + Math.exp(-d * 18) * 0.6 * (1 - d);
      data.set([255, 255, 255, Math.round(Math.min(1, a) * 255)], (y * size + x) * 4);
    }
  }
  glowMap = markShared(new THREE.DataTexture(data, size, size));
  glowMap.magFilter = THREE.LinearFilter;
  glowMap.minFilter = THREE.LinearFilter;
  glowMap.needsUpdate = true;
  return glowMap;
}

function glowSprite(color: number, size: number, opacity: number): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  // Every sprite shares one quad: freeing it with the stage would only force a re-upload.
  markShared(sprite.geometry);
  sprite.scale.setScalar(size);
  return sprite;
}

function bezier(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  u: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const v = 1 - u;
  return out.set(
    v * v * a.x + 2 * v * u * b.x + u * u * c.x,
    v * v * a.y + 2 * v * u * b.y + u * u * c.y,
    v * v * a.z + 2 * v * u * b.z + u * u * c.z,
  );
}

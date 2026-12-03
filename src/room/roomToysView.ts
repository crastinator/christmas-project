import * as THREE from 'three';
import { createRng, type Rng } from '../core/rng';
import { softDotTexture } from '../render/softDot';
import { EYES_DURATION, RoomToys, toyForHit, type ToyCue, type ToyId } from './toys';

export interface ToyHit {
  object: THREE.Object3D;
  toy: ToyId;
}

export interface ToyLights {
  fire: THREE.PointLight | null;
  candle: THREE.PointLight | null;
  tree: THREE.PointLight | null;
}

const FIRE_LIGHT = 4;
const CANDLE_LIGHT = 0.8;
const TREE_LIGHT = 1.6;
const HOVER_GLOW = new THREE.Color(0.4, 0.28, 0.12);
const SPARKS = 24;
const SMOKE = 14;

interface Glow {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
  /** Intensity factor the toy state asked for this frame. */
  state: number;
}

interface Particle {
  life: number;
  max: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
}

/**
 * Puts RoomToys on the room model: moves the Toy_* nodes, dims lights, hover glow, sparks from the
 * fire, smoke over the candle and the Grinch's eyes in the window. Presentation only.
 */
export class RoomToysView {
  readonly toys = new RoomToys();
  readonly hits: ToyHit[] = [];
  private readonly glows = new Map<ToyId, Glow[]>();
  private readonly hover = new Map<ToyId, number>();
  private hovered: ToyId | null = null;
  private glassHover = 0;
  private readonly rng: Rng = createRng(0x70e5).fork('room-toys');
  private reducedMotion = false;
  private time = 0;

  private readonly fire: THREE.Object3D | null;
  private readonly fireGlow: Glow[];
  private readonly embersGlow: Glow[];
  private readonly deskFlame: THREE.Object3D | null;
  private readonly deskFlameGlow: Glow[];
  private readonly bulbs: Glow[][];
  private readonly star: Glow[];
  private readonly pendulum: THREE.Object3D | null;
  private readonly stockings: (THREE.Object3D | null)[];
  private readonly straw: THREE.Object3D | null;
  private readonly quill: THREE.Object3D | null;
  private readonly curtains: THREE.Mesh[];
  private readonly presents: { node: THREE.Object3D | null; baseY: number; baseTurn: number }[];
  private readonly ties: (THREE.Object3D | null)[];

  private readonly sparks: Particle[] = [];
  private readonly sparkPoints: THREE.Points;
  private readonly smoke: Particle[] = [];
  private readonly smokePoints: THREE.Points;
  private sparkTimer = 0;
  private smokeTimer = 0;
  private readonly fireOrigin = new THREE.Vector3();
  private readonly candleOrigin = new THREE.Vector3();
  private readonly eyes: THREE.Group;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly pupilMat: THREE.MeshBasicMaterial;

  constructor(
    private readonly scene: THREE.Scene,
    room: THREE.Object3D,
    private readonly lights: ToyLights,
  ) {
    const node = (name: string): THREE.Object3D | null => room.getObjectByName(name) ?? null;

    room.traverse((o) => {
      const toy = toyForHit(o.name);
      if (!toy) return;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      o.add(box);
      this.hits.push({ object: box, toy });
    });

    this.fire = node('Fire');
    this.fireGlow = this.own(this.fire);
    this.embersGlow = this.own(node('Fire_Embers'));
    this.deskFlame = node('Toy_DeskFlame');
    this.deskFlameGlow = this.own(this.deskFlame);
    this.bulbs = ['Warm', 'Red', 'Green'].map((c) => this.own(node(`Tree_Bulbs_${c}`)));
    this.star = this.own(node('Tree_Star'));
    for (const g of this.star) {
      // The star glows with the lights; the gold material has no emission of its own.
      g.baseEmissive.setHex(0xe9b949);
      g.baseIntensity = 0.6;
    }
    this.pendulum = node('Toy_Pendulum');
    this.stockings = [node('Toy_Stocking_1'), node('Toy_Stocking_2')];
    this.straw = node('Toy_Straw');
    this.quill = node('Toy_Quill');
    this.curtains = [node('Curtain_1'), node('Curtain_2')].filter(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.morphTargetInfluences !== undefined,
    );
    this.ties = [node('Toy_Tie_1'), node('Toy_Tie_2')];
    this.presents = [1, 2, 3].map((i) => {
      const n = node(`Toy_Present_${i}`);
      return { node: n, baseY: n?.position.y ?? 0, baseTurn: n?.rotation.y ?? 0 };
    });

    this.glows.set('fire', [...this.fireGlow, ...this.embersGlow]);
    this.glows.set('candle', [...this.deskFlameGlow, ...this.own(node('Static_Candle'), false)]);
    this.glows.set('tree', [...this.star, ...this.bulbs.flat()]);
    this.glows.set('clock', [
      ...this.own(this.pendulum),
      ...this.own(node('Clock_Hour')),
      ...this.own(node('Clock_Minute')),
    ]);
    this.glows.set('stocking1', this.own(this.stockings[0] ?? null));
    this.glows.set('stocking2', this.own(this.stockings[1] ?? null));
    this.glows.set('straw', this.own(this.straw));
    this.glows.set('quill', this.own(this.quill));
    this.presents.forEach((p, i) => {
      this.glows.set(`present${i + 1}` as ToyId, this.own(p.node));
    });
    this.glows.set(
      'curtains',
      this.curtains.flatMap((c) => this.own(c)),
    );

    // The flame mesh has its origin on the floor at the room centre; its bounds say where it burns.
    if (this.fire) new THREE.Box3().setFromObject(this.fire).getCenter(this.fireOrigin);
    this.deskFlame?.getWorldPosition(this.candleOrigin);

    this.sparkPoints = this.particles(SPARKS, 0xffa040, 0.035, THREE.AdditiveBlending);
    this.smokePoints = this.particles(SMOKE, 0x9a9aa6, 0.07, THREE.NormalBlending);

    // The Grinch looking in: two green eyes in the dark outside, behind the frosted glass.
    this.eyeMat = new THREE.MeshBasicMaterial({
      color: 0x9cff5a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.pupilMat = new THREE.MeshBasicMaterial({
      color: 0x0b1408,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.eyes = new THREE.Group();
    this.eyes.name = 'GrinchEyes';
    // Sort both pupils above the eyes regardless of the camera angle, but below the frosted pane.
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), this.eyeMat);
      eye.renderOrder = -2;
      eye.scale.set(1.4, 0.6, 1);
      eye.position.set(side * 0.2, 0, 0);
      eye.rotation.z = side * -0.3;
      const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), this.pupilMat);
      pupil.renderOrder = -1;
      pupil.scale.set(0.22, 1, 1);
      pupil.position.set(-side * 0.02, 0, 0.001);
      eye.add(pupil);
      this.eyes.add(eye);
    }
    this.eyes.position.set(0.45, 1.75, -4.2);
    this.eyes.visible = false;
    scene.add(this.eyes);
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.toys.setReducedMotion(on);
  }

  press(toy: ToyId): ToyCue | undefined {
    return this.toys.press(toy);
  }

  /** Drawn curtains hide the sill: clicks there reach the curtains, not the globes. */
  get curtainsDrawn(): boolean {
    return this.toys.curtainsDrawn;
  }

  openCurtains(): ToyCue | undefined {
    return this.toys.openCurtains();
  }

  setHovered(toy: ToyId | null): void {
    this.hovered = toy;
  }

  get windowHover(): number {
    return this.glassHover;
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    const s = this.toys;
    const motion = this.reducedMotion ? 0.35 : 1;
    s.update(dt);

    // Fire: flames shrink into the embers; the embers keep breathing when the fire is out.
    const flicker = 0.82 + 0.1 * Math.sin(t * 11.3) + 0.06 * Math.sin(t * 23.7 + 1.3);
    if (this.fire) {
      this.fire.visible = s.fire > 0.02;
      this.fire.scale.set(1, Math.max(0.001, (0.9 + 0.12 * Math.sin(t * 9.1)) * s.fire), 1);
    }
    const breath = 0.55 + 0.25 * Math.sin(t * 1.7);
    setState(this.embersGlow, s.fire + (1 - s.fire) * breath);
    if (this.lights.fire) {
      this.lights.fire.intensity = FIRE_LIGHT * (flicker * s.fire + 0.12 * breath * (1 - s.fire));
    }

    // Desk candle.
    if (this.deskFlame) {
      this.deskFlame.visible = s.candle > 0.02;
      const f = 1 + 0.08 * Math.sin(t * 17 + 2);
      this.deskFlame.scale.set(s.candle, Math.max(0.001, s.candle * f), s.candle);
    }
    if (this.lights.candle) this.lights.candle.intensity = CANDLE_LIGHT * s.candle * flicker;

    // Tree lights: steady, twinkling in turns, or off.
    let lit = 0;
    this.bulbs.forEach((group, i) => {
      const twinkle =
        s.tree === 'twinkle' ? 0.15 + 0.85 * Math.max(0, Math.sin(t * 2.6 + i * 2.09)) : 1;
      setState(group, s.treeLight * twinkle);
      lit += twinkle / this.bulbs.length;
    });
    setState(this.star, s.treeLight * (0.8 + 0.2 * Math.sin(t * 1.3)));
    if (this.lights.tree) this.lights.tree.intensity = TREE_LIGHT * s.treeLight * (0.4 + 0.6 * lit);

    // Swinging things.
    if (this.pendulum) this.pendulum.rotation.z = s.pendulum;
    this.stockings.forEach((st, i) => {
      if (!st) return;
      const idle = 0.025 * motion * Math.sin(t * 1.1 + i * 1.7);
      st.rotation.x = (s.stockings[i]?.x ?? 0) * 0.35 + idle;
    });
    if (this.straw) this.straw.rotation.y = s.strawAngle;
    if (this.quill) {
      this.quill.rotation.x = s.quill.x * 0.25;
      this.quill.rotation.z = s.quill.x * 0.12;
    }

    // Presents hop: up, a quarter turn, squash on landing.
    this.presents.forEach((p, i) => {
      const hop = s.presents[i];
      if (!p.node || !hop) return;
      p.node.position.y = p.baseY + hop.height;
      p.node.rotation.y = p.baseTurn + hop.turn;
      const k = hop.squash;
      p.node.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
    });

    // Curtains: the model's "Closed" morph target; the tie-backs let go of the cloth first.
    const drawn = s.curtains * s.curtains * (3 - 2 * s.curtains);
    for (const c of this.curtains) {
      if (c.morphTargetInfluences) c.morphTargetInfluences[0] = drawn;
    }
    for (const tie of this.ties) {
      if (tie) tie.scale.setScalar(Math.max(0.001, 1 - Math.min(1, s.curtains * 4)));
    }

    // The Grinch's eyes: fade in, blink once, fade out.
    const age = EYES_DURATION - s.eyes;
    const env = s.eyes > 0 ? Math.min(1, age / 0.25, s.eyes / 0.4) : 0;
    const blink = age > 0.8 && age < 0.95 ? 0.1 : 1;
    this.eyes.visible = env > 0 && s.curtains < 0.5;
    this.eyeMat.opacity = env;
    this.pupilMat.opacity = env;
    this.eyes.scale.set(1, blink, 1);

    this.updateSparks(dt, s.fire);
    this.updateSmoke(dt, s.smoke > 0);
    this.applyGlow(dt);
  }

  /** A knock flash on the glass, 1 → 0; RoomView brightens the frost with it. */
  get knock(): number {
    return this.toys.knock;
  }

  /** Clock hands tremble after a push; radians to add. */
  handJiggle(phase: number): number {
    return this.toys.handJiggle * 0.06 * Math.sin(this.time * 38 + phase);
  }

  /** Clones the materials under a node so a toy can glow without lighting up the whole room. */
  private own(root: THREE.Object3D | null, emissiveFollowsState = true): Glow[] {
    const out: Glow[] = [];
    root?.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) {
        return;
      }
      const mat = o.material.clone();
      o.material = mat;
      const hasEmission = mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0;
      out.push({
        mat,
        baseEmissive: mat.emissive.clone(),
        baseIntensity: emissiveFollowsState && hasEmission ? mat.emissiveIntensity : 0,
        state: 1,
      });
    });
    return out;
  }

  private applyGlow(dt: number): void {
    const k = 1 - Math.exp(-10 * dt);
    const glassGoal = this.hovered === 'window' ? 1 : 0;
    this.glassHover += (glassGoal - this.glassHover) * k;
    for (const [toy, glows] of this.glows) {
      const goal = this.hovered === toy ? 1 : 0;
      const previous = this.hover.get(toy) ?? 0;
      const h = previous + (goal - previous) * k;
      this.hover.set(toy, h);
      for (const g of glows) {
        if (g.baseIntensity > 0) {
          g.mat.emissive.copy(g.baseEmissive);
          g.mat.emissiveIntensity = g.baseIntensity * g.state * (1 + 0.8 * h);
        } else {
          g.mat.emissive.copy(g.baseEmissive).lerp(HOVER_GLOW, h);
          g.mat.emissiveIntensity = 1;
        }
      }
    }
  }

  private particles(
    count: number,
    color: number,
    size: number,
    blending: THREE.Blending,
  ): THREE.Points {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setDrawRange(0, 0);
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color,
        size,
        map: softDotTexture(),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending,
      }),
    );
    points.frustumCulled = false;
    this.scene.add(points);
    return points;
  }

  private updateSparks(dt: number, fire: number): void {
    this.sparkTimer -= dt;
    if (!this.reducedMotion && fire > 0.6 && this.sparkTimer <= 0) {
      this.sparkTimer = this.rng.range(0.15, 0.9);
      const burst = this.rng.int(1, 3);
      for (let i = 0; i < burst && this.sparks.length < SPARKS; i++) {
        const p = this.fireOrigin.clone();
        p.x += this.rng.range(-0.1, 0.1);
        p.z += this.rng.range(-0.2, 0.2);
        const v = new THREE.Vector3(
          this.rng.range(0, 0.25),
          this.rng.range(0.5, 1),
          this.rng.range(-0.15, 0.15),
        );
        const max = this.rng.range(0.6, 1.3);
        this.sparks.push({ life: max, max, p, v });
      }
    }
    stepParticles(this.sparks, this.sparkPoints, dt, (q, h) => {
      q.v.x += Math.sin((this.time + q.max) * 7) * h * 0.3;
    });
  }

  private updateSmoke(dt: number, on: boolean): void {
    this.smokeTimer -= dt;
    if (on && this.smokeTimer <= 0 && this.smoke.length < SMOKE) {
      this.smokeTimer = 0.12;
      const p = this.candleOrigin.clone();
      p.y += 0.04;
      const v = new THREE.Vector3(this.rng.range(-0.02, 0.02), 0.18, this.rng.range(-0.02, 0.02));
      const max = this.rng.range(1.2, 1.8);
      this.smoke.push({ life: max, max, p, v });
    }
    stepParticles(this.smoke, this.smokePoints, dt, (q, h) => {
      q.v.x += Math.sin((this.time + q.max) * 3) * h * 0.05;
    });
  }
}

function setState(glows: Glow[], k: number): void {
  for (const g of glows) g.state = k;
}

function stepParticles(
  list: Particle[],
  points: THREE.Points,
  dt: number,
  drift: (p: Particle, dt: number) => void,
): void {
  const attr = points.geometry.getAttribute('position') as THREE.BufferAttribute;
  let n = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const q = list[i];
    if (!q) continue;
    q.life -= dt;
    if (q.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    drift(q, dt);
    q.p.addScaledVector(q.v, dt);
  }
  for (const q of list) attr.setXYZ(n++, q.p.x, q.p.y, q.p.z);
  points.geometry.setDrawRange(0, n);
  attr.needsUpdate = true;
}

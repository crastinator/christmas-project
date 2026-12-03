import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createRng } from '../core/rng';
import { GLOBES } from '../globe/defs';
import { GlobeView } from '../globe/globeView';
import { PALETTE } from '../render/palette';
import { softDotTexture } from '../render/softDot';
import {
  createFlyInPath,
  FLY_IN_DURATION,
  REDUCED_DURATION,
  type CameraPose,
  type FlyInPath,
} from './flyIn';
import { insetView, nearbyTouchHit, STACKED_ROOM_MENU } from './frame';
import { RoomToysView } from './roomToysView';
import type { ToyCue, ToyId } from './toys';

export type RoomPick =
  | { kind: 'globe'; index: number }
  | { kind: 'map' }
  | { kind: 'toy'; toy: ToyId }
  | { kind: 'coveredSill' };

/** Globe diameter on the sill, metres. */
const GLOBE_RADIUS = 0.2;
const BASE_FOV = 50;
/** Christmas Eve, 20:00 before the first globe; each finished globe moves the clock an hour on. */
export const CLOCK_START_HOUR = 20;

const FROST_FRAG = /* glsl */ `
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; }
    return v;
  }
  uniform float uKnock;
  uniform float uHover;
  void main() {
    vec2 d = abs(vUv - 0.5) * 2.0;
    float edge = max(d.x, d.y);
    float n = fbm(vUv * vec2(9.0, 7.0));
    float frost = smoothstep(0.6, 1.05, edge * 0.85 + n * 0.35 + (1.0 - vUv.y) * 0.12);
    vec3 col = mix(vec3(0.55, 0.65, 0.85), vec3(0.93, 0.96, 1.0), frost);
    float hover = uHover * (0.03 + frost * 0.10);
    gl_FragColor = vec4(col, 0.05 + frost * 0.75 + uKnock * 0.12 * (1.0 - frost) + hover);
  }
`;
const UV_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const SKY_FRAG = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vec3 top = vec3(0.012, 0.02, 0.06);
    vec3 horizon = vec3(0.07, 0.1, 0.22);
    gl_FragColor = vec4(mix(horizon, top, smoothstep(0.2, 0.9, vUv.y)), 1.0);
  }
`;

interface Hit {
  object: THREE.Object3D;
  pick: RoomPick;
}

/**
 * Santa's study (docs/ISTORIJA.md "Meniu kambarys"): the modelled room, four globes on the sill,
 * the night outside the window, and the camera fly-in into a globe. Presentation only.
 */
export class RoomView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.01, 60);
  readonly globes: GlobeView[] = [];
  loaded = false;
  private readonly hits: Hit[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly shot: CameraPose = {
    position: new THREE.Vector3(0.55, 1.6, 2.3),
    target: new THREE.Vector3(-0.35, 1.05, -1.5),
    fov: BASE_FOV,
  };
  private toys: RoomToysView | null = null;
  private reducedMotion = false;
  private readonly frostKnock = { value: 0 };
  private readonly frostHover = { value: 0 };
  private hourAngle = 0;
  private minuteAngle = 0;
  private outsideSnow: THREE.Points | null = null;
  private hourHand: THREE.Object3D | null = null;
  private minuteHand: THREE.Object3D | null = null;
  private time = 0;
  private fly: { path: FlyInPath | null; p: number; duration: number } | null = null;
  private readonly pose: CameraPose = {
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    fov: BASE_FOV,
  };
  private readonly sway = new THREE.Vector2();
  private inset = 0;
  private insetGoal = 0;
  private insetApplied = false;
  private viewDirty = true;
  /** Screen aspect, independent of the menu-card view offset. */
  private screenAspect = 1;
  private screenHeight = 1;
  private readonly stackedMenu = window.matchMedia(STACKED_ROOM_MENU);

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.scene.background = new THREE.Color(PALETTE.night);
    this.scene.add(new THREE.HemisphereLight(0x8090c0, 0x3a2418, 0.9));
    const moon = new THREE.DirectionalLight(0xa9bfff, 1.1);
    moon.position.set(-1.5, 5, -8);
    this.scene.add(moon);
    this.buildOutside();
    this.resize();
    window.addEventListener('resize', () => {
      this.resize();
    });
  }

  async load(url: string): Promise<void> {
    const gltf = await new GLTFLoader().loadAsync(url);
    const room = gltf.scene;
    this.scene.add(room);
    room.updateMatrixWorld(true);

    const node = (name: string): THREE.Object3D | undefined => room.getObjectByName(name);
    const worldPos = (name: string): THREE.Vector3 | null =>
      node(name)?.getWorldPosition(new THREE.Vector3()) ?? null;

    const shot = worldPos('Shot_Wide');
    const target = worldPos('Shot_Target');
    if (shot && target) {
      this.shot.position.copy(shot);
      this.shot.target.copy(target);
    }

    this.hourHand = node('Clock_Hour') ?? null;
    this.minuteHand = node('Clock_Minute') ?? null;
    this.setClock(CLOCK_START_HOUR);
    this.replaceWindowGlass(node('Window_Glass'));

    const lights: [string, number, number][] = [
      ['Light_Fire', 0xff8a3d, 4],
      ['Light_Candle', 0xffb860, 0.8],
      ['Light_Tree', 0xffc874, 1.6],
    ];
    const made = new Map<string, THREE.PointLight>();
    for (const [name, color, intensity] of lights) {
      const p = worldPos(name);
      if (!p) continue;
      const light = new THREE.PointLight(color, intensity, 0, 2);
      light.position.copy(p);
      this.scene.add(light);
      made.set(name, light);
    }

    const map = node('Hit_Map');
    if (map) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      map.add(box);
      this.hits.push({ object: box, pick: { kind: 'map' } });
    }
    this.toys = new RoomToysView(this.scene, room, {
      fire: made.get('Light_Fire') ?? null,
      candle: made.get('Light_Candle') ?? null,
      tree: made.get('Light_Tree') ?? null,
    });
    this.toys.setReducedMotion(this.reducedMotion);
    for (const h of this.toys.hits) {
      this.hits.push({ object: h.object, pick: { kind: 'toy', toy: h.toy } });
    }

    GLOBES.forEach((def, i) => {
      const slot = node(`Slot_${i + 1}`);
      if (!slot) return;
      const globe = new GlobeView(def.id, GLOBE_RADIUS, { dark: def.id === 'cave' });
      globe.root.position.copy(slot.getWorldPosition(new THREE.Vector3()));
      this.scene.add(globe.root);
      globe.setPulse(i === 0);
      this.globes.push(globe);
      this.hits.push({ object: globe.glass, pick: { kind: 'globe', index: i } });
    });
    this.scene.updateMatrixWorld(true);
    this.loaded = true;
  }

  /** Hour on the clock, 20..24 (24 = Kūčių midnight). */
  setClock(hour: number): void {
    this.hourAngle = -((hour % 12) / 12) * Math.PI * 2;
    this.minuteAngle = -(hour % 1) * Math.PI * 2;
    if (this.hourHand) this.hourHand.rotation.z = this.hourAngle;
    if (this.minuteHand) this.minuteHand.rotation.z = this.minuteAngle;
  }

  /** Calmer toys, no sparks (prefers-reduced-motion). */
  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.toys?.setReducedMotion(on);
  }

  /** Plays with a room toy; ignored during the fly-in. */
  pressToy(toy: ToyId): ToyCue | undefined {
    return this.fly ? undefined : this.toys?.press(toy);
  }

  /** Which half of the clock swing we're in; entering each half makes a tick or a tock. */
  get clockHalf(): boolean | undefined {
    const phase = this.toys?.toys.pendulumPhase;
    return phase === undefined ? undefined : phase >= Math.PI;
  }

  openCurtains(): ToyCue | undefined {
    return this.toys?.openCurtains();
  }

  /** Toy state, for tests and the debug API. */
  toyState(): ReturnType<RoomToysView['toys']['snapshot']> | null {
    return this.toys?.toys.snapshot() ?? null;
  }

  /** A screen point (CSS pixels) where a click reaches the toy, or null; for tests. */
  toyScreenPos(toy: ToyId, width: number, height: number): { x: number; y: number } | null {
    for (const h of this.toys?.hits ?? []) {
      if (h.toy !== toy) continue;
      const box = new THREE.Box3().setFromObject(h.object);
      const c = box.getCenter(new THREE.Vector3());
      const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.35);
      for (const [dx, dy] of [
        [0, 0],
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ] as const) {
        const p = new THREE.Vector3(c.x + dx * half.x, c.y + dy * half.y, c.z).project(this.camera);
        if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue;
        const pick = this.pick(p.x, p.y);
        if (pick?.kind === 'toy' && pick.toy === toy) {
          return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
        }
      }
    }
    return null;
  }

  pick(ndcX: number, ndcY: number): RoomPick | null {
    if (!this.loaded || this.fly) return null;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const found = this.raycaster.intersectObjects(
      this.hits.map((h) => h.object),
      false,
    )[0];
    if (!found) return null;
    const pick = this.hits.find((h) => h.object === found.object)?.pick ?? null;
    const behindCurtains =
      pick?.kind === 'globe' || (pick?.kind === 'toy' && pick.toy === 'window');
    return behindCurtains && this.toys?.curtainsDrawn ? { kind: 'coveredSill' } : pick;
  }

  /** Keep exact hits first; a missed fingertip gets a small radius around narrow toys. */
  pickTouch(x: number, y: number, width: number, height: number): RoomPick | null {
    const direct = this.pick(x, y);
    if (direct || !this.loaded || this.fly) return direct;
    return nearbyTouchHit(x, y, width, height, (nx, ny) => {
      const near = this.pick(nx, ny);
      return near?.kind === 'toy' ? near : null;
    });
  }

  highlight(pick: RoomPick | null): void {
    this.globes.forEach((g, i) => {
      g.setHighlighted(pick?.kind === 'globe' && pick.index === i);
    });
    const toy = pick?.kind === 'toy' ? pick.toy : null;
    this.toys?.setHovered(pick?.kind === 'coveredSill' ? 'curtains' : toy);
  }

  /** Screen position (CSS pixels) of a globe centre; used by tests and the hint arrow. */
  globeScreenPos(index: number, width: number, height: number): { x: number; y: number } | null {
    const g = this.globes[index];
    if (!g) return null;
    const p = g.center().project(this.camera);
    return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
  }

  beginFlyIn(index: number, reducedMotion: boolean): void {
    const g = this.globes[index];
    this.highlight(null);
    this.openCurtains();
    this.fly = {
      path: g && !reducedMotion ? createFlyInPath(this.currentShot(), g.center(), g.radius) : null,
      p: 0,
      duration: reducedMotion || !g ? REDUCED_DURATION : FLY_IN_DURATION,
    };
  }

  skipFlyIn(): void {
    if (this.fly) this.fly.p = 1;
  }

  get flyInDone(): boolean {
    return this.fly !== null && this.fly.p >= 1;
  }

  /** How much snow covers the screen, 0..1. */
  get curtain(): number {
    if (!this.fly) return 0;
    return this.fly.path ? this.fly.path.curtain(this.fly.p) : this.fly.p;
  }

  /** Pixels on the right covered by the menu card; the room is framed in the space left of it. */
  setRightInset(px: number): void {
    this.insetGoal = Math.max(0, px);
  }

  setPointerSway(x: number, y: number): void {
    this.sway.set(x, y);
  }

  render(frameDt: number): void {
    this.time += frameDt;
    if (this.toys) {
      this.toys.update(frameDt);
      this.frostKnock.value = this.toys.knock;
      this.frostHover.value = this.toys.windowHover;
      if (this.hourHand) this.hourHand.rotation.z = this.hourAngle + this.toys.handJiggle(0);
      if (this.minuteHand) {
        this.minuteHand.rotation.z = this.minuteAngle + this.toys.handJiggle(1.3);
      }
    }
    for (const g of this.globes) g.update(frameDt);
    this.updateOutsideSnow(frameDt);
    this.applyInset(frameDt);

    if (this.fly) {
      this.fly.p = Math.min(1, this.fly.p + frameDt / this.fly.duration);
      if (this.fly.path) {
        this.fly.path.pose(this.fly.p, this.pose);
        this.applyPose(this.pose.position, this.pose.target, this.pose.fov);
      } else {
        // Reduced motion / room not loaded: stay on the room shot while the snow covers it.
        const s = this.currentShot();
        this.applyPose(s.position, s.target, s.fov);
      }
    } else {
      const s = this.currentShot();
      this.applyPose(s.position, s.target, s.fov);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private currentShot(): CameraPose {
    // A gentle parallax towards the pointer keeps the room alive.
    const pos = this.shot.position.clone();
    pos.x += this.sway.x * 0.08;
    pos.y += this.sway.y * 0.04;
    const aspect = this.screenAspect;
    const target = this.shot.target.clone();
    // For the stacked portrait menu, pull back to keep the fire and clock above the card.
    const portrait = aspect <= 0.8;
    if (this.stackedMenu.matches) {
      const narrow = 1 - THREE.MathUtils.smoothstep(aspect, 0.44, 0.8);
      pos.lerpVectors(target, pos, 1.2 + 0.28 * narrow);
      const short = 1 - THREE.MathUtils.smoothstep(this.screenHeight, 650, 820);
      target.y -= 0.48 + 0.45 * short;
      target.x += 0.25;
    } else if (portrait) {
      // A rotated monitor can keep the card on the right, with a much narrower room area.
      pos.lerpVectors(target, pos, 1.55);
      target.x += 0.15;
    }
    const fov =
      aspect < 1.4
        ? Math.min(portrait ? 90 : 75, BASE_FOV * (1.4 / aspect) ** 0.6)
        : this.screenHeight <= 500
          ? 55
          : BASE_FOV;
    return { position: pos, target, fov };
  }

  private applyPose(position: THREE.Vector3, target: THREE.Vector3, fov: number): void {
    this.camera.position.copy(position);
    this.camera.lookAt(target);
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private applyInset(frameDt: number): void {
    const goal = this.fly ? 0 : this.insetGoal;
    // Snap on the first frame so the room does not slide in on load.
    const k = this.insetApplied ? 1 - Math.exp(-6 * frameDt) : 1;
    this.insetApplied = true;
    const next = this.inset + (goal - this.inset) * k;
    const settled = Math.abs(goal - next) < 0.5 ? goal : next;
    if (settled === this.inset && !this.viewDirty) return;
    this.inset = settled;
    this.viewDirty = false;
    const size = this.renderer.getSize(new THREE.Vector2());
    // A wider virtual frame viewed from its right part shifts the picture left by inset / 2.
    const v = insetView(size.x, size.y, this.inset);
    this.camera.aspect = v.aspect;
    this.camera.setViewOffset(v.fullWidth, size.y, v.offsetX, 0, size.x, size.y);
  }

  /** Camera position, for tests. */
  cameraPosition(): { x: number; y: number; z: number } {
    const p = this.camera.position;
    return { x: p.x, y: p.y, z: p.z };
  }

  private resize(): void {
    const size = this.renderer.getSize(new THREE.Vector2());
    this.screenAspect = size.x / Math.max(1, size.y);
    this.screenHeight = size.y;
    this.camera.aspect = this.screenAspect;
    this.camera.clearViewOffset();
    this.viewDirty = true;
  }

  private replaceWindowGlass(glass: THREE.Object3D | undefined): void {
    if (!(glass instanceof THREE.Mesh)) return;
    const box = new THREE.Box3().setFromObject(glass);
    const size = box.getSize(new THREE.Vector3());
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(size.x, size.y),
      new THREE.ShaderMaterial({
        vertexShader: UV_VERT,
        fragmentShader: FROST_FRAG,
        uniforms: { uKnock: this.frostKnock, uHover: this.frostHover },
        transparent: true,
        depthWrite: false,
      }),
    );
    box.getCenter(pane.position);
    glass.removeFromParent();
    this.scene.add(pane);
  }

  private buildOutside(): void {
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 18),
      new THREE.ShaderMaterial({
        vertexShader: UV_VERT,
        fragmentShader: SKY_FRAG,
        depthWrite: false,
      }),
    );
    sky.position.set(0, 4, -14);
    this.scene.add(sky);

    const rng = createRng(0x5747).fork('room-sky');
    const starCount = 260;
    const stars = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      stars.set([rng.range(-14, 14), rng.range(0.5, 10), -13.8], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    this.scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.05, sizeAttenuation: true }),
      ),
    );

    // Where the Guiding Star used to burn: a faint dashed outline of a star.
    const outline: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 === 0 ? 0.75 : 0.32;
      outline.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const ghost = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(outline),
      new THREE.LineDashedMaterial({
        color: PALETTE.gold,
        dashSize: 0.12,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.45,
      }),
    );
    ghost.computeLineDistances();
    ghost.position.set(-0.2, 3.4, -13.5);
    this.scene.add(ghost);

    const hillMat = new THREE.MeshStandardMaterial({ color: 0xc9d6ea, flatShading: true });
    for (const [x, z, r, h] of [
      [-6, -11, 5, 2.2],
      [1, -12, 6, 1.6],
      [7, -10.5, 4.5, 2.6],
      [-1.5, -8, 3.5, 0.9],
    ] as const) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
      hill.position.set(x, h / 2 - 0.6, z);
      this.scene.add(hill);
    }
    for (const [x, z, s] of [
      [-3.2, -7.2, 1],
      [-2.4, -7.8, 0.8],
      [2.8, -7.4, 1.1],
      [4, -8.2, 0.9],
    ] as const) {
      const tree = new THREE.Mesh(
        new THREE.ConeGeometry(0.45 * s, 1.6 * s, 6),
        new THREE.MeshStandardMaterial({ color: 0x1f3d36, flatShading: true }),
      );
      tree.position.set(x, 0.8 * s - 0.3, z);
      this.scene.add(tree);
    }

    const count = 400;
    const flakes = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      flakes.set([rng.range(-4, 4), rng.range(-1, 5), rng.range(-7, -2.6)], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
    this.outsideSnow = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.05,
        map: softDotTexture(),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.scene.add(this.outsideSnow);
  }

  private updateOutsideSnow(dt: number): void {
    if (!this.outsideSnow) return;
    const attr = this.outsideSnow.geometry.getAttribute('position') as THREE.BufferAttribute;
    // A knock on the glass shakes a gust of snow loose outside.
    const gust = this.frostKnock.value * (this.reducedMotion ? 0.3 : 1);
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) - dt * (0.35 + (i % 7) * 0.05) * (1 + gust * 3);
      if (y < -1) y += 6;
      attr.setY(i, y);
      let x = attr.getX(i) + (Math.sin(this.time * 0.7 + i) * 0.08 + gust * 1.2) * dt;
      if (x > 4) x -= 8;
      attr.setX(i, x);
    }
    attr.needsUpdate = true;
  }
}

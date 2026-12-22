import * as THREE from 'three';
import { CLOCK_START_HOUR, clockHour } from './clock';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createRng } from '../core/rng';
import { GLOBES, nextGlobe, type GlobeTheme } from '../globe/defs';
import { GlobeView } from '../globe/globeView';
import { t } from '../i18n';
import type { ElfModel, Kit, Models } from '../render/kit';
import { OPENING } from '../cutscene/memory';
import { P as PROLOGUE_AT } from '../cutscene/prologue';
import { easeInOut, type CameraFrame } from '../cutscene/timeline';
import type { Memory, MemoryPlace, MemoryStage } from './memoryStage';
import { OldGlobe } from './oldGlobe';
import { PrologueStage } from './prologueStage';
import type { PostFx } from '../render/postFx';
import { PALETTE } from '../render/palette';
import { softDotTexture } from '../render/softDot';
import {
  createFlyInPath,
  FLY_IN_DURATION,
  REDUCED_DURATION,
  type CameraPose,
  type FlyInPath,
} from './flyIn';
import {
  BASE_FOV,
  insetView,
  nearbyTouchHit,
  ROOM_NEAR_MAX,
  roomCameraPositions,
  roomNearAt,
  roomShot,
  SILL_GLOBE_RADIUS as GLOBE_RADIUS,
  STACKED_ROOM_MENU,
  type RoomScreen,
} from './frame';
import { RoomToysView } from './roomToysView';
import type { ToyCue, ToyId } from './toys';

export type RoomPick =
  | { kind: 'globe'; index: number }
  | { kind: 'map' }
  | { kind: 'toy'; toy: ToyId }
  | { kind: 'coveredSill' };

/** Christmas Eve, 20:00 before the first globe; each finished globe moves the clock an hour on. */
/** Where the Guiding Star burned, in the sky beyond the window. */
const STAR_PLACE = new THREE.Vector3(-0.2, 3.4, -13.5);
/** Celebration shards: hover height and how far in front of the sill globe they hang. */
const HOVER_Y = 1.75;
const HOVER_FORWARD = 0.45;
/** Part of each shard's flight spent rising to the hover point. */
const SHARD_RISE = 0.45;
/** The old globe of memories, on the pile of letters on the desk (art/blender/room.py). */
const OLD_GLOBE_PLACE = new THREE.Vector3(1.28, 0.833, -0.8);
/** The far plane: the room with its sky, and a memory's much wider valley. */
const ROOM_FAR = 60;
const PAST_FAR = 140;
/** Nothing in the past comes close to the camera, and its far village needs the depth steps. */
const PAST_NEAR = 0.25;
/** Seconds the camera takes from a cutscene's last shot back to the room shot. */
const RETURN_GLIDE = 1.8;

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
  readonly camera = new THREE.PerspectiveCamera(BASE_FOV, 1, ROOM_NEAR_MAX, ROOM_FAR);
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
  private fly: {
    path: FlyInPath | null;
    p: number;
    duration: number;
    dir: 1 | -1;
    /** Reduced motion: where the camera waits while the snow covers it. */
    hold: CameraPose | null;
  } | null = null;
  /** Shards flying from a completed globe to the star's place in the sky. */
  private celebration: {
    shards: THREE.Object3D[];
    from: THREE.Vector3;
    /** Where each shard hangs in front of the glass before it leaves through the window. */
    hover: THREE.Vector3[];
    t: number;
    duration: number;
    startGlow: number;
    fromHour: number;
    toHour: number;
  } | null = null;
  private starFill: THREE.Mesh | null = null;
  private hour = CLOCK_START_HOUR;
  /** What `updateStar` last showed; `starGlow` is the saved progress. */
  private starShown = 0;
  private starGlow = 0;
  private kitRef: Kit | null = null;
  private elfModel: ElfModel | null = null;
  /** Where the Guiding Star burned: a dashed outline once it is gone. */
  private ghost: THREE.Line | null = null;
  private prologue: PrologueStage | null = null;
  private oldGlobe: OldGlobe | null = null;
  private memory: MemoryStage | null = null;
  /** The camera easing over from `from` to wherever it should be now (into and out of a memory). */
  private glide: { from: CameraPose; t: number; duration: number } | null = null;
  /** A cutscene holds the camera; null = the room shot or the fly-in. */
  private cutsceneCamera: CameraPose | null = null;
  private readonly pose: CameraPose = {
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    fov: BASE_FOV,
  };
  private readonly sway = new THREE.Vector2();
  /** Glass centres of `globes`, refreshed every frame for the near plane. */
  private readonly globeCentres: THREE.Vector3[] = [];
  private inset = 0;
  private insetGoal = 0;
  private insetApplied = false;
  private viewDirty = true;
  /** Screen aspect, independent of the menu-card view offset. */
  private screenAspect = 1;
  private screenHeight = 1;
  private readonly stackedMenu = window.matchMedia(STACKED_ROOM_MENU);

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly postFx: PostFx,
  ) {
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

  async load(url: string, models: Promise<Models>): Promise<void> {
    const [gltf, { kit, elf }] = await Promise.all([new GLTFLoader().loadAsync(url), models]);
    this.elfModel = elf;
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

    this.kitRef = kit;
    GLOBES.forEach((def, i) => {
      const slot = node(`Slot_${i + 1}`);
      if (!slot) return;
      const globe = new GlobeView(def.id, GLOBE_RADIUS, kit, t(def.name), {
        dark: def.id === 'cave',
      });
      globe.root.position.copy(slot.getWorldPosition(new THREE.Vector3()));
      this.scene.add(globe.root);
      this.globes.push(globe);
      this.hits.push({ object: globe.glass, pick: { kind: 'globe', index: i } });
    });
    this.oldGlobe = new OldGlobe(kit);
    this.oldGlobe.root.position.copy(OLD_GLOBE_PLACE);
    this.oldGlobe.root.rotation.y = -0.2;
    this.scene.add(this.oldGlobe.root);
    this.scene.updateMatrixWorld(true);
    this.loaded = true;
  }

  /** Hour on the clock, 20..24 (24 = Kūčių midnight). */
  setClock(hour: number): void {
    this.hour = hour;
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
    if (!this.loaded || this.fly || this.cutsceneCamera) return null;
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
    if (direct || !this.loaded || this.fly || this.cutsceneCamera) return direct;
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

  /**
   * Into a globe from the room shot, or, after a cutscene, from where its last shot left the
   * camera (the prologue ends beside the first globe).
   */
  beginFlyIn(index: number, reducedMotion: boolean): void {
    const g = this.globes[index];
    // Still gliding out of a memory: from where the camera is, not from where it was going.
    const start = this.cutsceneCamera ?? (this.glide ? clonePose(this.pose) : this.currentShot());
    this.cutsceneCamera = null;
    this.glide = null;
    this.highlight(null);
    this.openCurtains();
    this.fly = {
      path: g && !reducedMotion ? createFlyInPath(start, g.center(), g.radius) : null,
      p: 0,
      duration: reducedMotion || !g ? REDUCED_DURATION : FLY_IN_DURATION,
      dir: 1,
      hold: start,
    };
  }

  /**
   * Sets up the prologue's props in the room (src/room/prologueStage.ts). False until the room
   * and the models have loaded; the caller then goes straight on without it.
   */
  startPrologue(firstCamera: THREE.Vector3): boolean {
    if (!this.loaded || !this.kitRef || !this.elfModel) return false;
    this.prologue?.dispose();
    this.highlight(null);
    this.openCurtains();
    this.prologue = new PrologueStage(
      this.scene,
      this.kitRef,
      this.elfModel,
      this.globes,
      STAR_PLACE,
      firstCamera,
    );
    return true;
  }

  /** Poses the prologue at cutscene time `t`. */
  updatePrologue(t: number, dt: number): void {
    this.prologue?.update(t, dt);
    // Until it bursts the star is whole, so neither its outline nor its regathered part shows.
    const whole = this.prologue !== null && t < PROLOGUE_AT.shatter;
    if (this.ghost) this.ghost.visible = !whole;
    if (this.starFill && whole) this.starFill.visible = false;
  }

  /** Clears the prologue's props; the star shows the saved progress again. */
  endPrologue(): void {
    this.prologue?.dispose();
    this.prologue = null;
    if (this.ghost) this.ghost.visible = true;
    this.updateStar(this.starGlow);
  }

  get prologueActive(): boolean {
    return this.prologue !== null;
  }

  /**
   * Sets up a memory (src/room/memoryStage.ts); the camera glides to its first shot from the room
   * shot. False until the room and the models have loaded.
   */
  startMemory(memory: Memory, reducedMotion: boolean): boolean {
    if (!this.loaded || !this.kitRef || !this.elfModel || !this.oldGlobe) return false;
    this.memory?.dispose();
    this.highlight(null);
    this.openCurtains();
    this.glide = reducedMotion
      ? null
      : { from: clonePose(this.currentShot()), t: 0, duration: OPENING.glide };
    this.memory = memory.stage({
      scene: this.scene,
      kit: this.kitRef,
      elf: this.elfModel,
      oldGlobe: this.oldGlobe,
      reducedMotion,
      night: {
        starPlace: STAR_PLACE,
        show: (star, hour) => {
          this.updateStar(star);
          this.setClock(hour);
        },
      },
    });
    // A cut to another place must not stall on its shaders.
    for (const place of this.memory.places) this.postFx.compile(place.scene, this.camera);
    return true;
  }

  /** Poses the memory at cutscene time `t`. */
  updateMemory(t: number): void {
    this.memory?.update(t);
    // The glide belongs to the room shot; a jump in time must not carry it into the past.
    if (t >= OPENING.glide) this.glide = null;
  }

  /** Clears the memory; `glide` eases the camera from its last shot back to the room shot. */
  endMemory(glide: boolean): void {
    this.memory?.dispose();
    this.memory = null;
    // The finale moves the star and the clock; both go back to the saved progress.
    this.updateStar(this.starGlow);
    this.setClock(clockHour(this.starGlow * GLOBES.length));
    const from = this.cutsceneCamera;
    this.cutsceneCamera = null;
    this.glide = glide && from ? { from, t: 0, duration: RETURN_GLIDE } : null;
  }

  /** The place a memory shows instead of the room, and where it is filmed from; for checks. */
  memoryPlace(): { scene: THREE.Scene; views: { position: THREE.Vector3; near: number }[] } | null {
    const place = this.place;
    if (!place) return null;
    return {
      scene: place.scene,
      views: place.cameras.map((position) => ({ position, near: PAST_NEAR })),
    };
  }

  private get place(): MemoryPlace | null {
    return this.memory?.place ?? null;
  }

  /** The cutscene's camera for this frame, or null to give the camera back to the room. */
  setCutsceneCamera(frame: CameraFrame | null): void {
    if (!frame) {
      this.cutsceneCamera = null;
      return;
    }
    this.cutsceneCamera ??= {
      position: new THREE.Vector3(),
      target: new THREE.Vector3(),
      fov: BASE_FOV,
    };
    this.cutsceneCamera.position.copy(frame.position);
    this.cutsceneCamera.target.copy(frame.target);
    this.cutsceneCamera.fov = frame.fov;
  }

  /** Screen aspect, for fitting cutscene shots. */
  get aspect(): number {
    return this.screenAspect;
  }

  /** The fly-in backwards: out of the glass, back to the room shot, the snow clearing. */
  beginFlyOut(index: number, reducedMotion: boolean): void {
    const g = this.globes[index];
    this.highlight(null);
    this.fly = {
      path: g && !reducedMotion ? createFlyInPath(this.currentShot(), g.center(), g.radius) : null,
      p: 1,
      duration: reducedMotion || !g ? REDUCED_DURATION : FLY_IN_DURATION,
      dir: -1,
      hold: null,
    };
  }

  get flyProgress(): number | null {
    return this.fly?.p ?? null;
  }

  get flyOutDone(): boolean {
    return this.fly === null || (this.fly.dir === -1 && this.fly.p <= 0);
  }

  /** Drops the finished fly-out so the room shot follows the pointer again. */
  endFly(): void {
    this.fly = null;
  }

  /**
   * Three shards rise from the globe and fly out of the window to the star's place; the star
   * fills in a little (n of 12 shards). Reduced motion: the star just brightens.
   */
  celebrate(index: number, starShards: number, reducedMotion: boolean): void {
    const g = this.globes[index];
    const kit = this.kitRef;
    const startGlow = this.starGlow;
    const from = g ? g.center() : new THREE.Vector3();
    const shards: THREE.Object3D[] = [];
    if (kit && !reducedMotion) {
      for (let i = 0; i < 3; i++) {
        const s = kit.clone('Shard');
        s.scale.setScalar(0.06);
        s.position.copy(from);
        this.scene.add(s);
        shards.push(s);
      }
    }
    // In the room, in front of the window glass (the wall is at z ≈ -2.2): a straight line to
    // the star would vanish into the wall at once.
    const hover = shards.map(
      (_, i) =>
        new THREE.Vector3(
          THREE.MathUtils.lerp(from.x, STAR_PLACE.x, 0.5) + (i - 1) * 0.22,
          HOVER_Y + (i === 1 ? 0.14 : 0),
          from.z + HOVER_FORWARD,
        ),
    );
    this.starGlow = starShards / 12;
    this.celebration = {
      shards,
      from,
      hover,
      t: 0,
      duration: reducedMotion ? 1.2 : 3.4,
      startGlow,
      // Each globe brings Kūčių midnight an hour closer (docs/ISTORIJA.md K5).
      fromHour: this.hour,
      toHour: clockHour(starShards / 3),
    };
  }

  get celebrationDone(): boolean {
    return this.celebration === null;
  }

  /** Marks completed globes, pulses the Play target, and updates the star and clock. */
  setProgress(completed: readonly GlobeTheme[]): void {
    const n = completed.length;
    const next = nextGlobe(completed);
    this.globes.forEach((g, i) => {
      const def = GLOBES[i];
      g.setCompleted(def !== undefined && completed.includes(def.id));
      g.setPulse(i === next);
    });
    this.setClock(clockHour(n));
    this.starGlow = (n * 3) / 12;
    this.updateStar(this.starGlow);
  }

  skipFlyIn(): void {
    if (this.fly) this.fly.p = this.fly.dir === 1 ? 1 : 0;
  }

  get flyInDone(): boolean {
    return this.fly !== null && this.fly.dir === 1 && this.fly.p >= 1;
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
    this.updateCelebration(frameDt);
    this.updateOutsideSnow(frameDt);
    this.applyInset(frameDt);

    if (this.fly) {
      this.fly.p = Math.min(
        1,
        Math.max(0, this.fly.p + (this.fly.dir * frameDt) / this.fly.duration),
      );
      if (this.fly.path) {
        this.fly.path.pose(this.fly.p, this.pose);
        this.applyPose(this.pose.position, this.pose.target, this.pose.fov);
      } else {
        // Reduced motion / room not loaded: stay put while the snow covers it.
        const s = this.fly.hold ?? this.currentShot();
        this.applyPose(s.position, s.target, s.fov);
      }
    } else {
      const s = this.glided(this.cutsceneCamera ?? this.currentShot(), frameDt);
      this.applyPose(s.position, s.target, s.fov);
    }
    this.postFx.render(this.place?.scene ?? this.scene, this.camera, frameDt);
  }

  /** `to`, or on the way to it while a glide lasts. */
  private glided(to: CameraPose, dt: number): CameraPose {
    const g = this.glide;
    if (!g) return to;
    g.t += dt;
    if (g.t >= g.duration) {
      this.glide = null;
      return to;
    }
    const k = easeInOut(g.t / g.duration);
    this.pose.position.lerpVectors(g.from.position, to.position, k);
    this.pose.target.lerpVectors(g.from.target, to.target, k);
    this.pose.fov = THREE.MathUtils.lerp(g.from.fov, to.fov, k);
    return this.pose;
  }

  private currentShot(): CameraPose {
    return roomShot(this.shot, this.screen(), this.sway);
  }

  private screen(): RoomScreen {
    return {
      aspect: this.screenAspect,
      height: this.screenHeight,
      stacked: this.stackedMenu.matches,
    };
  }

  /**
   * Every place the camera takes on this screen with its near plane, for the z-fighting and
   * near-plane checks (src/debug/zFightCheck.ts).
   */
  cameraViews(
    extra: readonly (readonly [number, number, number])[] = [],
  ): { position: THREE.Vector3; near: number }[] {
    const globes = this.globes.map((g) => g.center());
    return [
      ...roomCameraPositions(this.shot, this.screen(), globes, GLOBE_RADIUS),
      ...extra.map((p) => new THREE.Vector3(...p)),
    ].map((position) => ({ position, near: roomNearAt(position, globes, GLOBE_RADIUS) }));
  }

  private applyPose(position: THREE.Vector3, target: THREE.Vector3, fov: number): void {
    this.camera.position.copy(position);
    this.camera.lookAt(target);
    while (this.globeCentres.length < this.globes.length)
      this.globeCentres.push(new THREE.Vector3());
    this.globes.forEach((g, i) => g.center(this.globeCentres[i]));
    // A memory's place has coordinates of its own, with no sill globes in it.
    const away = this.place !== null;
    const near = away ? PAST_NEAR : roomNearAt(position, this.globeCentres, GLOBE_RADIUS);
    const far = away ? PAST_FAR : ROOM_FAR;
    if (this.camera.fov !== fov || this.camera.near !== near || this.camera.far !== far) {
      this.camera.far = far;
      this.camera.fov = fov;
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
  }

  private applyInset(frameDt: number): void {
    const goal = this.fly || this.cutsceneCamera ? 0 : this.insetGoal;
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

  /** The star outside the window and the clock as they are shown now, for tests. */
  nightShown(): { star: number; hour: number } {
    return { star: this.starShown, hour: this.hour };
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
    this.ghost = ghost;
    ghost.position.copy(STAR_PLACE);
    this.scene.add(ghost);
    // The star filling in, shard by shard.
    const shape = new THREE.Shape(outline.slice(0, 10).map((v) => new THREE.Vector2(v.x, v.y)));
    this.starFill = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({
        color: PALETTE.shard,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    this.starFill.position.copy(STAR_PLACE).setZ(STAR_PLACE.z + 0.01);
    this.starFill.visible = false;
    this.scene.add(this.starFill);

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

  private updateCelebration(dt: number): void {
    const c = this.celebration;
    if (!c) return;
    c.t += dt;
    const k = Math.min(1, c.t / c.duration);
    const star = STAR_PLACE;
    c.shards.forEach((s, i) => {
      const hover = c.hover[i] ?? star;
      // Staggered: rise out of the globe to hang in front of the glass, then out of the window
      // to the star, speeding up as they go.
      const u = THREE.MathUtils.clamp((k - i * 0.08) / 0.75, 0, 1);
      if (u < SHARD_RISE) {
        const a = THREE.MathUtils.smoothstep(u / SHARD_RISE, 0, 1);
        s.position.lerpVectors(c.from, hover, a);
        s.position.y += Math.sin(this.time * 3 + i) * 0.03 * a;
      } else {
        const b = (u - SHARD_RISE) / (1 - SHARD_RISE);
        s.position.lerpVectors(hover, star, b * b);
      }
      s.rotation.y += dt * 4;
      s.scale.setScalar(0.06 + 0.16 * THREE.MathUtils.smoothstep(u, 0, 0.25));
      s.visible = u > 0 && u < 1;
    });
    const glowK = THREE.MathUtils.clamp((k - 0.65) / 0.35, 0, 1);
    this.updateStar(c.startGlow + (this.starGlow - c.startGlow) * glowK);
    this.setClock(c.fromHour + (c.toHour - c.fromHour) * glowK);
    if (k >= 1) {
      for (const s of c.shards) s.removeFromParent();
      this.celebration = null;
    }
  }

  private updateStar(glow: number): void {
    this.starShown = glow;
    const fill = this.starFill;
    if (!fill) return;
    fill.visible = glow > 0;
    const mat = fill.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.min(1, 0.2 + glow * 1.6);
    fill.scale.setScalar(0.35 + glow * 0.65);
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

function clonePose(p: CameraPose): CameraPose {
  return { position: p.position.clone(), target: p.target.clone(), fov: p.fov };
}

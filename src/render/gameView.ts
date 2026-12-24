import * as THREE from 'three';
import { DT } from '../core/loop';
import { bowlFloor, GameGlobe } from '../globe/gameGlobe';
import type { StringKey } from '../i18n';
import { isoAzimuth } from '../input/iso';
import type { CameraShot, HudButton, HudIndicator, ViewHost } from '../rules/rule';
import { PLAYER_ID, type Simulation } from '../sim/simulation';
import type { Hud } from '../ui/hud';
import type { ElfClip, ElfRig, Models } from './kit';
import { BridgesView } from './bridgesView';
import { CaveView } from './caveView';
import { GoalView } from './goalView';
import { LakesView } from './lakesView';
import { buildLevel, type LevelHandles } from './levelView';
import { BRIDGES_LIGHTING, CAVE_LIGHTING, LIGHTING, PALETTE } from './palette';
import type { PostFx } from './postFx';
import type { QualityProfile } from './quality';
import { screenDim } from './screenDim';
import { SHADOW_MAX_HALF, shadowHalfSize, snapToTexel } from './shadowFrame';
import { SnowPuff } from './snowPuff';
import { disposeTree } from './dispose';
import { orthoViewHeight } from './viewSize';

const NO_LEVEL_HANDLES: LevelHandles = {
  lamps: [],
  tree: null,
  houses: [],
  bells: [],
  stone: null,
  reindeer: null,
  showTree: () => undefined,
  flame: null,
};

const ISO_ELEVATION = Math.atan(1 / Math.SQRT2);
const CAMERA_DISTANCE = 60;
/** How fast the camera glides to a rule's shot (per second): 98 % of the way in a second. */
const SHOT_EASE = 4;
const VIEW_HEIGHT = 9.5;
/** How much closer the camera is in the cave's hall. */
const HALL_VIEW = 0.8;
/** Shared, never filled: no clipping without allocating a new array every frame. */
const NO_PLANES: THREE.Plane[] = [];
const MOON_OFFSET = new THREE.Vector3(-12, 22, 8);
const MOON_DIR = MOON_OFFSET.clone().normalize();
/** Knocked over: seconds to hit the snow, seconds to get back up, how far he leans (rad). */
const TUMBLE_FALL = 0.22;
const TUMBLE_RISE = 0.35;
const TUMBLE_PITCH = 1.35;
/** Seconds of the landing at the end of the fly-in (docs/ISTORIJA.md K16). */
const LANDING_TIME = 1.6;
const ELF_FADE = 0.18;
/** A hop down a ledge: m/s up at the start and the gravity that brings him down, m/s². */
const HOP_UP = 1.6;
const HOP_GRAVITY = 20;
/** Size of the snow puff where a hop lands (1 = the landing from the fly-in). */
const HOP_PUFF = 0.45;
/** Metres above the bottom of the ball where a falling elf disappears, so none of him crosses it. */
const ELF_SINK = 0.6;
/** Seconds the elf drops back onto the ledge after a fall. */
const BACK_DROP = 0.3;

export class GameView implements ViewHost {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  /** The level inside the globe; rules add their objects here. */
  readonly worldRoot = new THREE.Group();
  private globe: GameGlobe | null = null;
  private readonly frameFns = new Set<(alpha: number) => void>();
  /** Trees rules hide, with how many hide each; kept here as rules start before the level is built. */
  private readonly hiddenTrees = new Map<number, number>();
  private showTree: LevelHandles['showTree'] = () => undefined;
  private readonly shotFns = new Set<() => CameraShot | null>();
  /** The rule's shot the camera is on or gliding to, and how much of it is applied (0..1). */
  private shot: CameraShot | null = null;
  private shotMix = 0;
  /** The eased size of the shot, so one shot glides into the next. */
  private readonly shotSize = { width: 0, height: 0 };
  /** Reduced motion: this frame the camera cuts to a rule's shot, or back from it. */
  private cut = false;
  private elevation = ISO_ELEVATION;
  private rig: ElfRig | null = null;
  private clip: ElfClip = 'idle';
  private readonly camTarget = new THREE.Vector3();
  /** Metres above the ground while hopping down a ledge, its speed, and the last tick looked at. */
  private hop = 0;
  private hopVel = 0;
  private hopTick = -1;
  private camStep = 0;
  private sim: Simulation | null = null;
  private readonly hemi = new THREE.HemisphereLight(PALETTE.shadowBlue, PALETTE.night, 1.6);
  private readonly moon = new THREE.DirectionalLight(0xdfe8ff, 1.6);
  /** Dark overlay driven by the `view.visibility` stat; under the HUD and touch controls. */
  private readonly dim: HTMLElement;
  private dimOpacity = 0;
  /** Black over the screen while going into the cave's hall or out of it. */
  private readonly veil: HTMLElement;
  private veilOpacity = 0;
  /** Planes (in the level's space) round the hall while inside; the level outside is cut off. */
  private readonly hallClip: THREE.Plane[] = [];
  private readonly black = new THREE.Color(0x020305);
  private profile: QualityProfile | null = null;
  private reducedMotion = false;
  /** 0 = gameplay framing on the elf, 1 = the whole globe in view. */
  private zoomOut = 0;
  private shadowHalf = SHADOW_MAX_HALF;
  private readonly shadowOrigin = new THREE.Vector3();
  private landingZoom = 0;
  /** The player's own zoom (wheel, pinch, - / =): 0 = on the elf, 1 = the whole globe. */
  private userZoomGoal = 0;
  private userZoom = 0;
  private landing = -1;
  /** Seconds since a shake knocked the elf over (-1 = on his feet). */
  private tumble = -1;
  /** Simulation tick of the fall: the pose follows the sim's time, not the frame clock. */
  private tumbleTick = 0;
  private tumbleTime = 0;
  private tumbleYaw = 0;
  private tumblePuffed = false;
  /** 0..1: the camera leaves the shake's wide view to watch the elf fall. */
  private tumbleFocus = 0;
  private tumbleShake = false;
  /** The landing puff of this run has been thrown. */
  private landed = true;
  /** Seconds since the elf was put back after a fall into the abyss (-1 = none). */
  private backFromFall = -1;
  private puffAfterDrop = false;
  private aspect = 1;
  private goals: GoalView | null = null;
  private lakes: LakesView | null = null;
  private bridges: BridgesView | null = null;
  private cave: CaveView | null = null;
  private readonly offs: (() => void)[] = [];
  private readonly puff = new SnowPuff();
  /** What attach() put into worldRoot; rule objects there belong to their rules. */
  private readonly owned: THREE.Object3D[] = [];
  /** Seconds left of the interact gesture. */
  private interacting = 0;
  /** Current (eased) camera azimuth; input is mapped relative to it. */
  azimuth = isoAzimuth(0);

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    private readonly postFx: PostFx,
    private readonly parent: HTMLElement,
    private readonly hud: Hud,
  ) {
    this.dim = document.createElement('div');
    this.dim.className = 'screen-dim';
    this.dim.style.opacity = '0';
    this.renderer.domElement.after(this.dim);
    this.veil = document.createElement('div');
    this.veil.className = 'screen-veil';
    this.dim.after(this.veil);
    this.scene.add(this.hemi);
    this.moon.position.copy(MOON_OFFSET);
    this.moon.castShadow = true;
    this.moon.shadow.camera.far = 60;
    this.setShadowHalf(SHADOW_MAX_HALF);
    this.scene.add(this.moon, this.moon.target);
    this.resize();
    window.addEventListener('resize', () => {
      this.resize();
    });
  }

  setQuality(profile: QualityProfile): void {
    this.profile = profile;
    this.globe?.setSnowCount(profile.snow);
    this.moon.castShadow = profile.shadows;
    this.moon.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    this.moon.shadow.map?.dispose();
    this.moon.shadow.map = null;
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.globe?.setReducedMotion(on);
  }

  attach(sim: Simulation, models: Models, globeName: StringKey): void {
    this.detach();
    this.sim = sim;
    this.hop = 0;
    this.hopTick = -1;
    const globe = new GameGlobe(
      models.kit,
      sim.world.grid.radius,
      globeName,
      this.profile?.snow ?? 1500,
      undefined,
      sim.world.heights?.abyss ?? 0,
    );
    globe.setReducedMotion(this.reducedMotion);
    globe.content.add(this.worldRoot);
    this.scene.add(globe.tilt);
    this.scene.background = globe.background;
    this.globe = globe;
    const level = this.buildLevel(sim, models);
    this.rig = models.elf.create();
    this.rig.actions.idle.play();
    // Yaw first, then the pitch of a fall about the elf's own side axis.
    this.rig.root.rotation.order = 'YXZ';
    this.own(this.rig.root, this.puff.mesh);
    this.clip = 'idle';
    this.goals = new GoalView(sim, models.kit, level, this.rig.root);
    this.own(this.goals.root);
    if (sim.world.lakes) {
      this.lakes = new LakesView(sim, models.kit, level.flame, this.worldRoot);
      this.own(this.lakes.root);
    }
    this.offs.push(
      sim.events.on('interact:done', () => {
        this.interacting = 0.45;
      }),
      sim.events.on('player:respawn', (e) => {
        this.tumble = -1;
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
    this.camTarget.set(sim.player.x, sim.player.y, sim.player.z);
  }

  /**
   * Hopping down a ledge (globe 3) the sim drops the elf a whole level in one tick; the view
   * turns that into a short hop: a little up, then down with gravity, a puff where he lands.
   * Returns the drawn height while hopping, else null.
   */
  private hopY(sim: Simulation, x: number, z: number, dt: number): number | null {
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
      this.puff.start(x, p.y, z, HOP_PUFF);
      return null;
    }
    return p.y + this.hop;
  }

  /** Compiles the attached globe's shaders in the background, during the fly-in. */
  precompile(): void {
    if (this.globe) this.postFx.compile(this.scene, this.camera);
  }

  /** Removes the previous run's globe and level (replay, another globe). */
  detach(): void {
    this.clearDim();
    for (const off of this.offs.splice(0)) off();
    this.goals?.dispose();
    this.goals = null;
    this.lakes?.dispose();
    this.lakes = null;
    this.bridges = null;
    this.cave?.dispose();
    this.cave = null;
    // Only the view's own objects: the next run's rules have already added theirs (they are made
    // with the simulation, before attach), and old rules removed theirs when switched off.
    for (const o of this.owned.splice(0)) {
      o.removeFromParent();
      if (o !== this.puff.mesh) disposeTree(o);
    }
    if (this.rig) {
      this.rig.mixer.stopAllAction();
      this.rig.mixer.uncacheRoot(this.rig.mixer.getRoot());
      // The bone texture is per rig; disposeTree only frees geometry and materials.
      this.rig.root.traverse((o) => {
        if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
      });
    }
    if (this.globe) {
      this.worldRoot.removeFromParent();
      this.globe.tilt.removeFromParent();
      disposeTree(this.globe.tilt);
      this.globe.background.dispose();
    }
    this.globe = null;
    this.rig = null;
    this.sim = null;
    this.showTree = () => undefined;
    this.landing = -1;
    this.backFromFall = -1;
    this.tumble = -1;
    this.tumbleFocus = 0;
    this.tumbleShake = false;
    this.zoomOut = 0;
    this.landingZoom = 0;
    this.userZoom = 0;
    this.userZoomGoal = 0;
    this.shot = null;
    this.shotMix = 0;
    this.elevation = ISO_ELEVATION;
  }

  /** Zooms out (delta > 0) or in, towards the whole globe; presentation only. */
  zoomBy(delta: number): void {
    if (!Number.isFinite(delta) || delta === 0 || this.shot) return;
    this.userZoomGoal = Math.min(1, Math.max(0, this.userZoomGoal + delta));
  }

  /** Starts the landing: the whole globe in view, the elf drops in with a snow puff. */
  beginLanding(): void {
    this.landing = 0;
    this.landed = false;
    this.landingZoom = this.reducedMotion ? 0 : 1;
    this.zoomOut = this.landingZoom;
  }

  rotate(dir: -1 | 1): void {
    if (!this.shot) this.camStep += dir;
  }

  addToWorld(obj: THREE.Object3D): () => void {
    this.worldRoot.add(obj);
    return () => obj.removeFromParent();
  }

  addIndicator(ind: HudIndicator): () => void {
    return this.hud.addIndicator(ind);
  }

  addButton(button: HudButton): () => void {
    return this.hud.addButton(button);
  }

  addShot(fn: () => CameraShot | null): () => void {
    this.shotFns.add(fn);
    return () => this.shotFns.delete(fn);
  }

  /** Picks up the rules' shot and eases the camera's size and height towards it (or back). */
  private updateShot(dt: number): void {
    let shot: CameraShot | null = null;
    for (const fn of this.shotFns) shot ??= fn();
    const ease = this.reducedMotion ? 1 : 1 - Math.exp(-SHOT_EASE * dt);
    if (shot) {
      // From ordinary play the size starts at the shot's own: only the mix moves.
      const k = this.shotMix < 0.01 ? 1 : ease;
      this.shotSize.width += (shot.width - this.shotSize.width) * k;
      this.shotSize.height += (shot.height - this.shotSize.height) * k;
    }
    this.cut = this.reducedMotion && (shot !== null || this.shot !== null);
    this.shot = shot;
    this.shotMix += ((shot ? 1 : 0) - this.shotMix) * ease;
    if (!shot && this.shotMix < 0.001) this.shotMix = 0;
    this.elevation += ((shot?.elevation ?? ISO_ELEVATION) - this.elevation) * ease;
  }

  onFrame(fn: (alpha: number) => void): () => void {
    this.frameFns.add(fn);
    return () => this.frameFns.delete(fn);
  }

  lowDetail(): boolean {
    return this.profile?.level === 'low';
  }

  elf(): THREE.Object3D | null {
    return this.rig?.root ?? null;
  }

  hideTree(index: number): () => void {
    this.hiddenTrees.set(index, (this.hiddenTrees.get(index) ?? 0) + 1);
    this.showTree(index, false);
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const left = (this.hiddenTrees.get(index) ?? 1) - 1;
      if (left > 0) {
        this.hiddenTrees.set(index, left);
        return;
      }
      this.hiddenTrees.delete(index);
      this.showTree(index, true);
    };
  }

  render(alpha: number, frameDt: number): void {
    this.updateShot(frameDt);
    const shot = this.shot;
    const sim = this.sim;
    // The world waits for an answer: its last step is over, there is nothing to blend.
    if (sim?.prompt) alpha = 1;
    if (sim) {
      const p = sim.player;
      const x = p.prevX + (p.x - p.prevX) * alpha;
      const z = p.prevZ + (p.z - p.prevZ) * alpha;
      const y = this.hopY(sim, x, z, frameDt) ?? p.prevY + (p.y - p.prevY) * alpha;
      this.updateElf(x, y, z, p.facing, p.speed, frameDt, alpha);
      const follow = this.cut ? 1 : 1 - Math.exp(-(shot ? SHOT_EASE : 6) * frameDt);
      const goalX = shot?.x ?? x * (1 - this.zoomOut);
      const goalZ = shot?.z ?? z * (1 - this.zoomOut);
      // The camera stays on the ledge while the elf drops into the abyss.
      const goalY = shot?.y ?? (sim.fall ? sim.fall.fromY : y) * (1 - this.zoomOut);
      this.camTarget.x += (goalX - this.camTarget.x) * follow;
      this.camTarget.y += (goalY - this.camTarget.y) * follow;
      this.camTarget.z += (goalZ - this.camTarget.z) * follow;
    }
    if (this.landing >= 0) {
      this.landing += frameDt;
      // Hold the whole globe for a moment, then glide in to the elf.
      const k = Math.min(1, Math.max(0, (this.landing - 0.35) / (LANDING_TIME - 0.35)));
      // Reduced motion: no camera glide, the elf's framing from the first frame.
      this.landingZoom = this.reducedMotion ? 0 : 1 - k * k * (3 - 2 * k);
      if (this.landing >= LANDING_TIME) this.landing = -1;
    }
    // A shake pulls the camera back so the whole globe and the Grinch's hands are in view.
    const grinch = sim ? sim.shake.grinch : 0;
    const ease = this.reducedMotion ? 1 : 1 - Math.exp(-10 * frameDt);
    this.userZoom += (this.userZoomGoal - this.userZoom) * ease;
    // Stay on the elf until the shake is over, or the camera would swing out and back in.
    if (this.tumble >= 0) this.tumbleShake = true;
    if (!sim || sim.shake.phase === 'idle') this.tumbleShake = false;
    const focusGoal = this.tumble >= 0 || this.tumbleShake ? 1 : 0;
    this.tumbleFocus += (focusGoal - this.tumbleFocus) * (1 - Math.exp(-8 * frameDt));
    this.cave?.advance(frameDt);
    // In the cave's hall a shake rocks the hall; the camera stays with the elf.
    const shakeZoom = this.cave?.inside ? 0 : grinch * 0.9 * (1 - this.tumbleFocus);
    this.zoomOut = Math.max(this.landingZoom, shakeZoom, this.userZoom);
    const dark = 1 - grinch * 0.45;
    const light = this.cave ? CAVE_LIGHTING : this.bridges ? BRIDGES_LIGHTING : LIGHTING;
    this.hemi.color.set(light.sky);
    this.hemi.groundColor.set(light.ground);
    this.moon.color.set(light.moon);
    this.hemi.intensity = light.hemi * dark;
    this.moon.intensity = 1.6 * dark;
    const inside = this.cave?.inside ?? false;
    if (inside) {
      // The hall is a place of its own: no moon, no glass, no snow.
      this.hemi.intensity = light.hemi * 0.8 * dark;
      this.moon.intensity = 0;
    }
    this.globe?.setHidden(inside);
    if (this.globe) this.scene.background = inside ? this.black : this.globe.background;
    // On the mountain the camera goes round with the elf, the rock always behind him.
    const yaw = sim && this.cave ? this.cave.cameraYaw(sim.player.x, sim.player.z) : null;
    const goal =
      shot?.azimuth ??
      (yaw === null ? isoAzimuth(this.camStep) : yaw + this.camStep * (Math.PI / 2));
    const turn = Math.atan2(Math.sin(goal - this.azimuth), Math.cos(goal - this.azimuth));
    const turnRate = yaw !== null || this.shotMix > 0.05 ? SHOT_EASE : 12;
    this.azimuth += turn * (this.cut ? 1 : 1 - Math.exp(-turnRate * frameDt));
    this.updateProjection();
    this.placeCamera();
    this.updateShadowFrame();
    this.globe?.setClear(this.shotMix);
    this.globe?.setGlare(this.zoomOut, sim?.shake.phase === 'shaking' ? grinch : 0, frameDt);
    const shaker = sim?.shake.shaker;
    this.globe?.update(
      frameDt,
      shaker?.pitch ?? 0,
      shaker?.roll ?? 0,
      Math.min(1, (shaker?.angularSpeed ?? 0) / 1.2),
      grinch,
      this.azimuth,
    );
    this.goals?.update(frameDt);
    this.lakes?.update(frameDt);
    if ((this.bridges || this.cave) && this.rig) {
      const cheap = this.profile?.level === 'low' || this.aspect < 0.8;
      this.bridges?.update(frameDt, cheap, this.camera, this.rig.root);
      this.cave?.update(frameDt, cheap, this.camera, this.rig.root);
    }
    this.puff.update(frameDt);
    for (const fn of this.frameFns) fn(alpha);
    this.updateDim();
    this.updateVeil();
    this.updateClip();
    this.hud.update();
    this.postFx.render(this.scene, this.camera, frameDt);
    this.renderer.clippingPlanes = NO_PLANES;
  }

  private updateVeil(): void {
    const v = Math.round((this.cave?.veil ?? 0) * 100) / 100;
    if (v === this.veilOpacity) return;
    this.veilOpacity = v;
    this.veil.style.opacity = String(v);
  }

  /** Inside the hall, whatever rules put outside it (on the ledges) is cut away. */
  private updateClip(): void {
    const local = this.cave?.inside ? this.cave.clipPlanes() : null;
    if (!local) {
      this.renderer.clippingPlanes = NO_PLANES;
      return;
    }
    this.worldRoot.updateWorldMatrix(true, false);
    while (this.hallClip.length < local.length) this.hallClip.push(new THREE.Plane());
    this.hallClip.length = local.length;
    local.forEach((p, k) => this.hallClip[k]?.copy(p).applyMatrix4(this.worldRoot.matrixWorld));
    this.renderer.clippingPlanes = this.hallClip;
  }

  private updateElf(
    x: number,
    ground: number,
    z: number,
    facing: number,
    speed: number,
    dt: number,
    alpha: number,
  ): void {
    const elf = this.rig;
    if (!elf) return;
    let y = ground;
    if (this.landing >= 0 && this.landing < 0.55) {
      const k = this.landing / 0.55;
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
        if (this.puffAfterDrop) this.puff.start(x, ground, z);
        this.puffAfterDrop = false;
      }
    }
    const fall = this.updateTumble(alpha);
    y += fall.y;
    elf.root.position.set(x, y, z);
    const falling = this.sim?.fall ?? null;
    // Into the abyss: he tips over and spins as he drops out of sight.
    const drop = falling
      ? Math.min(1, (((this.sim?.clock.tick ?? 0) - falling.tick + alpha) * DT) / 0.3)
      : 0;
    elf.root.rotation.x = fall.pitch + (falling ? drop * 0.9 : 0);
    if (falling) elf.root.rotation.y += dt * 6;
    // The sim lets him drop far below the ball; he is gone once he reaches its bottom.
    const bottom =
      falling && this.globe
        ? Math.max(-(this.sim?.world.heights?.abyss ?? 0), bowlFloor(this.globe.shape, x, z))
        : -Infinity;
    elf.root.visible = (this.landing < 0 || this.landing > 0.05) && y > bottom + ELF_SINK;
    if (this.landing >= 0.55 && !this.landed) {
      this.landed = true;
      this.puff.start(x, ground, z);
    }
    if (this.tumble >= 0 && !this.tumblePuffed && this.tumble >= TUMBLE_FALL) {
      this.tumblePuffed = true;
      this.puff.start(x, ground, z);
    }
    // Knocked over, the elf faces the way he slides and lands on his belly.
    const yaw = this.tumble >= 0 ? this.tumbleYaw : facing;
    let diff = yaw - elf.root.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (!falling) {
      elf.root.rotation.y += diff * (1 - Math.exp(-(this.tumble >= 0 ? 30 : 14) * dt));
    }
    const carrying = this.sim?.goals?.carrying() ?? false;
    let next: ElfClip =
      speed > 0.2 ? (carrying ? 'carry' : 'walk') : carrying ? 'carry_idle' : 'idle';
    this.interacting = Math.max(0, this.interacting - dt);
    if (this.interacting > 0 && !carrying) next = 'interact';
    if (this.landing >= 0.55 && this.landing < 1.1) next = 'land';
    if (falling) next = 'idle';
    if (this.backFromFall >= 0) next = 'land';
    if (this.tumble >= 0) next = this.tumble > this.tumbleTime - TUMBLE_RISE ? 'land' : 'idle';
    if (next !== this.clip) this.play(next);
    if (this.clip === 'walk' || this.clip === 'carry') {
      elf.actions[this.clip].timeScale = Math.max(0.6, speed / 2.6);
    }
    elf.mixer.update(dt);
  }

  /** The fall's pose: a hop and a pitch onto the belly, lying still, then back up. */
  private updateTumble(alpha: number): { y: number; pitch: number } {
    if (this.tumble < 0 || !this.sim) return { y: 0, pitch: 0 };
    this.tumble = Math.max(0, (this.sim.clock.tick - this.tumbleTick + alpha) * DT);
    const t = this.tumble;
    const end = this.tumbleTime + 0.1;
    if (t >= end) {
      this.tumble = -1;
      return { y: 0, pitch: 0 };
    }
    const smooth = (k: number): number => k * k * (3 - 2 * k);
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

  private play(clip: ElfClip): void {
    const elf = this.rig;
    if (!elf) return;
    const from = elf.actions[this.clip];
    const to = elf.actions[clip];
    to.reset().play();
    from.crossFadeTo(to, ELF_FADE, false);
    this.clip = clip;
  }

  /** Removes the smoke dimming; outside the globe nothing else would update it. */
  clearDim(): void {
    this.dimOpacity = 0;
    this.dim.style.opacity = '0';
    this.veilOpacity = 0;
    this.veil.style.opacity = '0';
    this.renderer.clippingPlanes = NO_PLANES;
  }

  private updateDim(): void {
    const v = this.sim ? this.sim.stats.get('view.visibility', PLAYER_ID) : 1;
    const opacity = Math.round(screenDim(v) * 1000) / 1000;
    if (opacity === this.dimOpacity) return;
    this.dimOpacity = opacity;
    this.dim.style.opacity = String(opacity);
  }

  private updateProjection(): void {
    // In the cave's hall the camera comes closer: a room, not a mountain.
    const near = this.cave?.inside ? HALL_VIEW : 1;
    const play = orthoViewHeight(VIEW_HEIGHT * near, this.aspect);
    // The whole globe, pedestal included, fits the shorter side.
    const shape = this.globe?.shape;
    const r = shape ? shape.domeRadius : 13;
    const whole = Math.max(r * 2.7, (r * 2.6) / this.aspect);
    const free = play + (whole - play) * this.zoomOut;
    const framed = Math.max(this.shotSize.height, this.shotSize.width / this.aspect);
    const h = free + (framed - free) * this.shotMix;
    // The ball's centre is above the ground, the pedestal below it: centre the pair on screen.
    const lift =
      ((shape ? shape.domeY : 0) - r * 0.18) *
      Math.cos(this.elevation) *
      this.zoomOut *
      (1 - this.shotMix);
    this.camera.top = h / 2 + lift;
    this.camera.bottom = -h / 2 + lift;
    this.camera.left = (-h * this.aspect) / 2;
    this.camera.right = (h * this.aspect) / 2;
    this.camera.updateProjectionMatrix();
  }

  /** The shadow box follows what the camera sees, so its texels are not spent on the far side. */
  private updateShadowFrame(): void {
    if (!this.moon.castShadow) return;
    const c = this.camera;
    const half = shadowHalfSize(c.right - c.left, c.top - c.bottom, this.elevation);
    if (half !== this.shadowHalf) this.setShadowHalf(half);
    const texel = (half * 2) / this.moon.shadow.mapSize.x;
    // At the cap the box is the old whole-globe box: centred on the globe, not on the elf.
    const centre = half >= SHADOW_MAX_HALF ? this.shadowOrigin : this.camTarget;
    snapToTexel(centre, MOON_DIR, texel, this.moon.target.position);
    this.moon.position.copy(this.moon.target.position).add(MOON_OFFSET);
  }

  private setShadowHalf(half: number): void {
    this.shadowHalf = half;
    const s = this.moon.shadow.camera;
    s.left = s.bottom = -half;
    s.right = s.top = half;
    s.updateProjectionMatrix();
  }

  private placeCamera(): void {
    const horiz = Math.cos(this.elevation) * CAMERA_DISTANCE;
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.azimuth) * horiz,
      Math.sin(this.elevation) * CAMERA_DISTANCE,
      this.camTarget.z + Math.cos(this.azimuth) * horiz,
    );
    this.camera.lookAt(this.camTarget);
  }

  private resize(): void {
    const w = this.parent.clientWidth || window.innerWidth;
    const h = this.parent.clientHeight || window.innerHeight;
    this.aspect = w / h;
  }

  /** Objects rules put into the level (drifts, icicles, coal…), for tests. */
  ruleObjectCount(): number {
    return this.worldRoot.children.filter((o) => !this.owned.includes(o)).length;
  }

  private own(...objects: THREE.Object3D[]): void {
    this.worldRoot.add(...objects);
    this.owned.push(...objects);
  }

  /** The level's meshes; returns the objects the goals change (none in globes 3 and 4). */
  private buildLevel(sim: Simulation, models: Models): LevelHandles {
    if (sim.world.cave) {
      this.cave = new CaveView(sim, models.kit);
      this.own(this.cave.root);
      return NO_LEVEL_HANDLES;
    }
    if (sim.world.bridges) {
      this.bridges = new BridgesView(sim, models.kit);
      this.own(this.bridges.root);
      return NO_LEVEL_HANDLES;
    }
    const { root, handles } = buildLevel(sim.world, models.kit);
    this.own(root);
    this.showTree = handles.showTree;
    for (const index of this.hiddenTrees.keys()) this.showTree(index, false);
    return handles;
  }
}

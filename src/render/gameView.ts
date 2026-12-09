import * as THREE from 'three';
import { bowlFloor, GameGlobe } from '../globe/gameGlobe';
import type { StringKey } from '../i18n';
import type { HudIndicator, ViewHost } from '../rules/rule';
import { PLAYER_ID, type Simulation } from '../sim/simulation';
import type { Hud } from '../ui/hud';
import { loadModels, type ElfClip, type ElfRig, type Models } from './kit';
import { BridgesView } from './bridgesView';
import { GoalView } from './goalView';
import { LakesView } from './lakesView';
import { buildLevel, type LevelHandles } from './levelView';
import { BRIDGES_LIGHTING, LIGHTING, PALETTE } from './palette';
import type { PostFx } from './postFx';
import type { QualityProfile } from './quality';
import { screenDim } from './screenDim';
import { SHADOW_MAX_HALF, shadowHalfSize, snapToTexel } from './shadowFrame';
import { SnowPuff } from './snowPuff';
import { CameraFraming } from './cameraFraming';
import { ElfMotion, type ElfPose } from './elfMotion';
import { disposeTree, mountInto } from './dispose';
import { orthoViewHeight } from './viewSize';

const NO_LEVEL_HANDLES: LevelHandles = {
  lamps: [],
  tree: null,
  houses: [],
  bells: [],
  stone: null,
  reindeer: null,
  flame: null,
};

const ISO_ELEVATION = Math.atan(1 / Math.SQRT2);
const CAMERA_DISTANCE = 60;
const VIEW_HEIGHT = 9.5;
const MOON_OFFSET = new THREE.Vector3(-12, 22, 8);
const MOON_DIR = MOON_OFFSET.clone().normalize();
const ELF_FADE = 0.18;

export class GameView implements ViewHost {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  /** The level inside the globe; rules add their objects here. */
  readonly worldRoot = new THREE.Group();
  readonly addToWorld = mountInto(this.worldRoot);
  private globe: GameGlobe | null = null;
  private readonly frameFns = new Set<(alpha: number) => void>();
  private elf: ElfRig | null = null;
  private clip: ElfClip = 'idle';
  private sim: Simulation | null = null;
  private readonly hemi = new THREE.HemisphereLight(PALETTE.shadowBlue, PALETTE.night, 1.6);
  private readonly moon = new THREE.DirectionalLight(0xdfe8ff, 1.6);
  /** Dark overlay driven by the `view.visibility` stat; under the HUD and touch controls. */
  private readonly dim: HTMLElement;
  private dimOpacity = 0;
  private profile: QualityProfile | null = null;
  private reducedMotion = false;
  private shadowHalf = SHADOW_MAX_HALF;
  private readonly shadowOrigin = new THREE.Vector3();
  private aspect = 1;
  private goals: GoalView | null = null;
  private lakes: LakesView | null = null;
  private bridges: BridgesView | null = null;
  private readonly puff = new SnowPuff();
  private readonly elfMotion = new ElfMotion();
  private readonly framing = new CameraFraming();
  /** What attach() put into worldRoot; rule objects there belong to their rules. */
  private readonly owned: THREE.Object3D[] = [];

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

  /** Current (eased) camera azimuth; input is mapped relative to it. */
  get azimuth(): number {
    return this.framing.azimuth;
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
    this.framing.setReducedMotion(on);
    this.globe?.setReducedMotion(on);
  }

  attach(sim: Simulation, models: Models, globeName: StringKey): void {
    this.detach();
    this.sim = sim;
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
    this.elf = models.elf.create();
    this.elf.actions.idle.play();
    // Yaw first, then the pitch of a fall about the elf's own side axis.
    this.elf.root.rotation.order = 'YXZ';
    this.own(this.elf.root, this.puff.mesh);
    this.clip = 'idle';
    this.goals = new GoalView(sim, models.kit, level, this.elf.root);
    this.own(this.goals.root);
    if (sim.world.lakes) {
      this.lakes = new LakesView(sim, models.kit, level.flame, this.worldRoot);
      this.own(this.lakes.root);
    }
    const abyss = sim.world.heights?.abyss ?? 0;
    this.elfMotion.attach(sim, (x, z) => Math.max(-abyss, bowlFloor(globe.shape, x, z)));
    this.framing.target.set(sim.player.x, sim.player.y, sim.player.z);
  }

  /** Compiles the attached globe's shaders in the background, during the fly-in. */
  precompile(): void {
    if (this.globe) this.postFx.compile(this.scene, this.camera);
  }

  /** Removes the previous run's globe and level (replay, another globe). */
  detach(): void {
    this.clearDim();
    this.goals?.dispose();
    this.goals = null;
    this.lakes?.dispose();
    this.lakes = null;
    this.bridges = null;
    // Only the view's own objects: the next run's rules have already added theirs (they are made
    // with the simulation, before attach), and old rules removed theirs when switched off.
    for (const o of this.owned.splice(0)) {
      o.removeFromParent();
      if (o !== this.puff.mesh) disposeTree(o);
    }
    if (this.elf) {
      this.elf.mixer.stopAllAction();
      this.elf.mixer.uncacheRoot(this.elf.mixer.getRoot());
      // The bone texture is per rig; disposeTree only frees geometry and materials.
      this.elf.root.traverse((o) => {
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
    this.elf = null;
    this.sim = null;
    this.elfMotion.detach();
    this.framing.reset();
  }

  /** Zooms out (delta > 0) or in, towards the whole globe; presentation only. */
  zoomBy(delta: number): void {
    this.framing.zoomBy(delta);
  }

  /** Starts the landing: the whole globe in view, the elf drops in with a snow puff. */
  beginLanding(): void {
    this.elfMotion.beginLanding();
    this.framing.beginLanding();
  }

  rotate(dir: -1 | 1): void {
    this.framing.rotate(dir);
  }

  addIndicator(ind: HudIndicator): () => void {
    return this.hud.addIndicator(ind);
  }

  onFrame(fn: (alpha: number) => void): () => void {
    this.frameFns.add(fn);
    return () => this.frameFns.delete(fn);
  }

  withModels(fn: (models: Models) => void): () => void {
    let on = true;
    loadModels(import.meta.env.BASE_URL).then(
      (models) => {
        if (on) fn(models);
      },
      () => {
        // The app reports a failed load; a rule still works without its models.
      },
    );
    return () => {
      on = false;
    };
  }

  render(alpha: number, frameDt: number): void {
    const sim = this.sim;
    const step = this.elfMotion.advance(frameDt, alpha);
    if (step.pose) this.drawElf(step.pose, frameDt);
    this.framing.advance(frameDt, sim, step);
    const grinch = sim ? sim.shake.grinch : 0;
    const dark = 1 - grinch * 0.45;
    const light = this.bridges ? BRIDGES_LIGHTING : LIGHTING;
    this.hemi.color.set(light.sky);
    this.hemi.groundColor.set(light.ground);
    this.moon.color.set(light.moon);
    this.hemi.intensity = light.hemi * dark;
    this.moon.intensity = 1.6 * dark;
    this.updateProjection();
    this.placeCamera();
    this.updateShadowFrame();
    this.globe?.setGlare(
      this.framing.zoomOut,
      sim?.shake.phase === 'shaking' ? grinch : 0,
      frameDt,
    );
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
    if (this.bridges && this.elf) {
      const cheap = this.profile?.level === 'low' || this.aspect < 0.8;
      this.bridges.update(frameDt, cheap, this.camera, this.elf.root);
    }
    this.puff.update(frameDt);
    for (const fn of this.frameFns) fn(alpha);
    this.updateDim();
    this.hud.update();
    this.postFx.render(this.scene, this.camera, frameDt);
  }

  private drawElf(pose: ElfPose, dt: number): void {
    for (const p of pose.puffs) this.puff.start(p.x, p.y, p.z, p.size);
    const elf = this.elf;
    if (!elf) return;
    elf.root.position.set(pose.x, pose.y, pose.z);
    elf.root.rotation.x = pose.pitch;
    elf.root.rotation.y = pose.yaw;
    elf.root.visible = pose.visible;
    if (pose.clip !== this.clip) this.play(pose.clip);
    if (this.clip === 'walk' || this.clip === 'carry') {
      elf.actions[this.clip].timeScale = pose.walkScale;
    }
    elf.mixer.update(dt);
  }

  private play(clip: ElfClip): void {
    const elf = this.elf;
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
  }

  private updateDim(): void {
    const v = this.sim ? this.sim.stats.get('view.visibility', PLAYER_ID) : 1;
    const opacity = Math.round(screenDim(v) * 1000) / 1000;
    if (opacity === this.dimOpacity) return;
    this.dimOpacity = opacity;
    this.dim.style.opacity = String(opacity);
  }

  private updateProjection(): void {
    const play = orthoViewHeight(VIEW_HEIGHT, this.aspect);
    // The whole globe, pedestal included, fits the shorter side.
    const shape = this.globe?.shape;
    const r = shape ? shape.domeRadius : 13;
    const whole = Math.max(r * 2.7, (r * 2.6) / this.aspect);
    const h = play + (whole - play) * this.framing.zoomOut;
    // The ball's centre is above the ground, the pedestal below it: centre the pair on screen.
    const lift =
      ((shape ? shape.domeY : 0) - r * 0.18) * Math.cos(ISO_ELEVATION) * this.framing.zoomOut;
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
    const half = shadowHalfSize(c.right - c.left, c.top - c.bottom, ISO_ELEVATION);
    if (half !== this.shadowHalf) this.setShadowHalf(half);
    const texel = (half * 2) / this.moon.shadow.mapSize.x;
    // At the cap the box is the old whole-globe box: centred on the globe, not on the elf.
    const centre = half >= SHADOW_MAX_HALF ? this.shadowOrigin : this.framing.target;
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
    const horiz = Math.cos(ISO_ELEVATION) * CAMERA_DISTANCE;
    this.camera.position.set(
      this.framing.target.x + Math.sin(this.azimuth) * horiz,
      Math.sin(ISO_ELEVATION) * CAMERA_DISTANCE,
      this.framing.target.z + Math.cos(this.azimuth) * horiz,
    );
    this.camera.lookAt(this.framing.target);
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

  /** The level's meshes; returns the objects the goals change (none in the bridges globe). */
  private buildLevel(sim: Simulation, models: Models): LevelHandles {
    if (sim.world.bridges) {
      this.bridges = new BridgesView(sim, models.kit);
      this.own(this.bridges.root);
      return NO_LEVEL_HANDLES;
    }
    const { root, handles } = buildLevel(sim.world, models.kit);
    this.own(root);
    return handles;
  }
}

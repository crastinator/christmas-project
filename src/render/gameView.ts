import * as THREE from 'three';
import { isoAzimuth } from '../input/iso';
import type { HudIndicator, ViewHost } from '../rules/rule';
import { PLAYER_ID, type Simulation } from '../sim/simulation';
import type { Hud } from '../ui/hud';
import { TileFlag } from '../world/grid';
import { isSoftwareRenderer, pixelRatioFor, rendererName } from './quality';
import { PALETTE } from './palette';
import { screenDim } from './screenDim';
import { orthoViewHeight } from './viewSize';

const ISO_ELEVATION = Math.atan(1 / Math.SQRT2);
const CAMERA_DISTANCE = 40;
const VIEW_HEIGHT = 15;

export class GameView implements ViewHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  readonly worldRoot = new THREE.Group();
  private readonly frameFns = new Set<(alpha: number) => void>();
  private readonly elf = createElf();
  private readonly camTarget = new THREE.Vector3();
  private camStep = 0;
  private animTime = 0;
  private sim: Simulation | null = null;
  /** Dark overlay driven by the `view.visibility` stat; under the HUD and touch controls. */
  private readonly dim: HTMLElement;
  private dimOpacity = 0;
  /** Current (eased) camera azimuth; input is mapped relative to it. */
  azimuth = isoAzimuth(0);

  constructor(
    private readonly parent: HTMLElement,
    private readonly hud: Hud,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    const software = isSoftwareRenderer(rendererName(this.renderer.getContext()));
    this.renderer.setPixelRatio(pixelRatioFor(window.devicePixelRatio, software));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    parent.prepend(this.renderer.domElement);
    this.dim = document.createElement('div');
    this.dim.className = 'screen-dim';
    this.dim.style.opacity = '0';
    this.renderer.domElement.after(this.dim);

    this.scene.background = new THREE.Color(PALETTE.night);
    this.scene.add(this.worldRoot);
    this.addLights();
    this.resize();
    window.addEventListener('resize', () => {
      this.resize();
    });
  }

  attach(sim: Simulation): void {
    this.sim = sim;
    this.buildWorld(sim);
    this.worldRoot.add(this.elf);
    this.camTarget.set(sim.player.x, 0, sim.player.z);
  }

  rotate(dir: -1 | 1): void {
    this.camStep += dir;
  }

  addToWorld(obj: THREE.Object3D): () => void {
    this.worldRoot.add(obj);
    return () => obj.removeFromParent();
  }

  addIndicator(ind: HudIndicator): () => void {
    return this.hud.addIndicator(ind);
  }

  onFrame(fn: (alpha: number) => void): () => void {
    this.frameFns.add(fn);
    return () => this.frameFns.delete(fn);
  }

  render(alpha: number, frameDt: number): void {
    const sim = this.sim;
    if (sim) {
      const p = sim.player;
      const x = p.prevX + (p.x - p.prevX) * alpha;
      const z = p.prevZ + (p.z - p.prevZ) * alpha;
      this.animTime += frameDt * (p.speed > 0 ? p.speed * 2.2 : 0);
      this.elf.position.set(x, Math.abs(Math.sin(this.animTime)) * 0.08, z);
      this.elf.rotation.y = p.facing;
      const follow = 1 - Math.exp(-6 * frameDt);
      this.camTarget.x += (x - this.camTarget.x) * follow;
      this.camTarget.z += (z - this.camTarget.z) * follow;
    }
    const goal = isoAzimuth(this.camStep);
    this.azimuth += (goal - this.azimuth) * (1 - Math.exp(-12 * frameDt));
    this.placeCamera();
    for (const fn of this.frameFns) fn(alpha);
    this.updateDim();
    this.hud.update();
    this.renderer.render(this.scene, this.camera);
  }

  private updateDim(): void {
    const v = this.sim ? this.sim.stats.get('view.visibility', PLAYER_ID) : 1;
    const opacity = Math.round(screenDim(v) * 1000) / 1000;
    if (opacity === this.dimOpacity) return;
    this.dimOpacity = opacity;
    this.dim.style.opacity = String(opacity);
  }

  private placeCamera(): void {
    const horiz = Math.cos(ISO_ELEVATION) * CAMERA_DISTANCE;
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.azimuth) * horiz,
      Math.sin(ISO_ELEVATION) * CAMERA_DISTANCE,
      this.camTarget.z + Math.cos(this.azimuth) * horiz,
    );
    this.camera.lookAt(this.camTarget);
  }

  private resize(): void {
    const w = this.parent.clientWidth || window.innerWidth;
    const h = this.parent.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    const viewHeight = orthoViewHeight(VIEW_HEIGHT, aspect);
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.left = (-viewHeight * aspect) / 2;
    this.camera.right = (viewHeight * aspect) / 2;
    this.camera.updateProjectionMatrix();
  }

  private addLights(): void {
    this.scene.add(new THREE.HemisphereLight(PALETTE.shadowBlue, PALETTE.night, 1.6));
    const moon = new THREE.DirectionalLight(0xdfe8ff, 1.6);
    moon.position.set(-12, 20, 8);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const s = moon.shadow.camera;
    s.left = s.bottom = -16;
    s.right = s.top = 16;
    this.scene.add(moon);
  }

  private buildWorld(sim: Simulation): void {
    const { grid, houses, rocks, tree } = sim.world;
    const tiles = grid.indices();
    const tileMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.3, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }),
      tiles.length,
    );
    tileMesh.receiveShadow = true;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    tiles.forEach((idx, n) => {
      const t = grid.pos(idx);
      const w = grid.tileCenter(t.x, t.z);
      m.makeTranslation(w.x, -0.15, w.z);
      tileMesh.setMatrixAt(n, m);
      const color = grid.has(idx, TileFlag.Road)
        ? PALETTE.road
        : grid.has(idx, TileFlag.Plaza)
          ? PALETTE.plaza
          : (t.x + t.z) % 2 === 0
            ? PALETTE.snow
            : PALETTE.snowAlt;
      tileMesh.setColorAt(n, c.set(color));
    });
    this.worldRoot.add(tileMesh);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(grid.radius + 1, grid.radius + 1.6, 1.4, 64),
      new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.7 }),
    );
    base.position.y = -1;
    this.worldRoot.add(base);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(grid.radius + 1, 0.12, 8, 96),
      new THREE.MeshStandardMaterial({ color: PALETTE.gold, metalness: 0.8, roughness: 0.3 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.3;
    this.worldRoot.add(rim);

    const treeObj = createTree();
    treeObj.position.set(tree.x, 0, tree.z);
    this.worldRoot.add(treeObj);
    for (const h of houses) {
      const house = createHouse();
      house.position.set(h.x, 0, h.z);
      house.rotation.y = h.rotY;
      this.worldRoot.add(house);
    }
    for (const r of rocks) {
      const rock = createRock(r.r, r.h);
      rock.position.set(r.x, 0, r.z);
      rock.rotation.y = r.rotY;
      this.worldRoot.add(rock);
    }
  }
}

function mesh(geo: THREE.BufferGeometry, color: number, emissive = 0): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8 });
  if (emissive) {
    mat.emissive.set(emissive);
    mat.emissiveIntensity = 1.2;
  }
  const out = new THREE.Mesh(geo, mat);
  out.castShadow = true;
  out.receiveShadow = true;
  return out;
}

function createElf(): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(new THREE.CapsuleGeometry(0.22, 0.3, 4, 8), PALETTE.pine);
  body.position.y = 0.42;
  const head = mesh(new THREE.SphereGeometry(0.17, 12, 8), 0xf2c9a5);
  head.position.y = 0.82;
  const hat = mesh(new THREE.ConeGeometry(0.17, 0.4, 8), PALETTE.berry);
  hat.position.set(0, 1.08, -0.04);
  hat.rotation.x = -0.35;
  const pompom = mesh(new THREE.SphereGeometry(0.06, 8, 6), PALETTE.snow);
  pompom.position.set(0, 1.27, -0.12);
  g.add(body, head, hat, pompom);
  return g;
}

function createTree(): THREE.Group {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.5, 6), PALETTE.wood);
  trunk.position.y = 0.25;
  g.add(trunk);
  [1.3, 1.0, 0.7].forEach((r, i) => {
    const cone = mesh(new THREE.ConeGeometry(r, 1.2, 7), PALETTE.pine);
    cone.position.y = 0.9 + i * 0.75;
    g.add(cone);
  });
  const star = mesh(new THREE.OctahedronGeometry(0.22), PALETTE.gold, PALETTE.gold);
  star.position.y = 3.1;
  g.add(star);
  const glow = new THREE.PointLight(PALETTE.warm, 6, 9);
  glow.position.y = 2.2;
  g.add(glow);
  return g;
}

/** A stack of chunky stones that widens towards the top, so icicles can hang from the overhang. */
function createRock(r: number, h: number): THREE.Group {
  const g = new THREE.Group();
  const lower = mesh(new THREE.DodecahedronGeometry(r * 0.85, 0), PALETTE.stone);
  lower.scale.set(1, (h * 0.55) / (r * 0.85), 1);
  lower.position.y = h * 0.3;
  const upper = mesh(new THREE.DodecahedronGeometry(r, 0), PALETTE.stoneLight);
  upper.scale.set(1.25, (h * 0.35) / r, 1.25);
  upper.position.y = h * 0.72;
  upper.rotation.y = 0.6;
  const cap = mesh(
    new THREE.SphereGeometry(r * 0.9, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    PALETTE.snow,
  );
  cap.scale.y = 0.35;
  cap.position.y = h * 0.95;
  g.add(lower, upper, cap);
  return g;
}

function createHouse(): THREE.Group {
  const g = new THREE.Group();
  const walls = mesh(new THREE.BoxGeometry(1.8, 1.3, 1.6), PALETTE.wood);
  walls.position.y = 0.65;
  const roof = mesh(new THREE.ConeGeometry(1.55, 1, 4), PALETTE.berry);
  roof.position.y = 1.8;
  roof.rotation.y = Math.PI / 4;
  const snowCap = mesh(new THREE.ConeGeometry(1.0, 0.45, 4), PALETTE.snow);
  snowCap.position.y = 2.1;
  snowCap.rotation.y = Math.PI / 4;
  const window_ = mesh(new THREE.BoxGeometry(0.4, 0.4, 0.05), PALETTE.warm, PALETTE.warm);
  window_.position.set(0, 0.75, 0.81);
  g.add(walls, roof, snowCap, window_);
  return g;
}

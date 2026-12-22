import * as THREE from 'three';
import { createRng } from '../core/rng';
import { M, MEMORY_I } from '../cutscene/memoryForest';
import { disposeTree } from '../render/dispose';
import { glowSprite } from '../render/glow';
import { hingeAtBase, isMesh, type Kit } from '../render/kit';
import { PALETTE } from '../render/palette';
import { softDotTexture } from '../render/softDot';
import type { OldGlobe } from './oldGlobe';

const { smoothstep, lerp } = THREE.MathUtils;

/** The past, in its own coordinates: the child at the origin looks along -z. */
const STAR = new THREE.Vector3(16, 10.5, -50);
const VALLEY_Y = -8.5;
const VILLAGE = new THREE.Vector3(12.5, VALLEY_Y, -43);
/** Radius of the patch of valley the star lights; it ends well short of the ledge. */
const LIGHT_POOL = 11;
/** The snow no starlight falls on. */
const VALLEY_DARK = 0x59606e;
const NIGHT = 0x2c2115;
/** What an old photograph does to every colour but the child's. */
const SEPIA = new THREE.Color(1.0, 0.8, 0.54);
const YELLOWED = 0.82;

/** Where Santa stands at the window; the reflection is as far behind the glass as he is before it. */
const SANTA = new THREE.Vector3(0.58, 0.12, -1.35);
const GLASS_Z = -2.38;
const REFLECTION = 0.85;

const SKY_FRAG = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vec3 top = vec3(0.028, 0.019, 0.011);
    vec3 horizon = vec3(0.21, 0.14, 0.072);
    gl_FragColor = vec4(mix(horizon, top, smoothstep(0.32, 0.8, vUv.y)), 1.0);
  }
`;
const UV_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
/** The star's light in the air: soft at its sides, strongest at the star. */
const BEAM_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vDown;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vDown = 1.0 - uv.y;
    gl_Position = projectionMatrix * mv;
  }
`;
const BEAM_FRAG = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vDown;
  void main() {
    float side = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
    float a = side * mix(0.34, 0.1, vDown) * smoothstep(0.0, 0.06, vDown);
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * a, a);
  }
`;
const POOL_FRAG = /* glsl */ `
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = 0.42 * (1.0 - smoothstep(0.7, 1.0, d));
    gl_FragColor = vec4(vec3(1.0, 0.83, 0.52) * a, a);
  }
`;

/**
 * Memory I on stage (src/cutscene/memoryForest.ts): the old globe on the desk and Santa
 * with his reflection in the room's scene, and the past in a scene of its own. Everything is a function of
 * the cutscene time; `dispose` leaves the room as it was.
 */
export class MemoryStage {
  /** Fifty years ago; drawn instead of the room while `inPast`. */
  readonly past = new THREE.Scene();
  private readonly child: THREE.Group;
  private readonly arm: THREE.Group | null;
  private readonly star = new THREE.Group();
  private readonly starGlow: THREE.Sprite;
  private readonly snow: THREE.Points;
  private readonly flakes: { x: number; y: number; z: number; speed: number }[] = [];
  private readonly santa: THREE.Group;
  private readonly reflection = new THREE.Group();
  private readonly candle = new THREE.Vector3();
  private time = 0;

  constructor(
    room: THREE.Scene,
    kit: Kit,
    private readonly oldGlobe: OldGlobe,
  ) {
    this.past.background = new THREE.Color(NIGHT);
    this.past.fog = new THREE.Fog(NIGHT, 14, 95);
    this.past.add(new THREE.HemisphereLight(0xe2c79a, 0x4a3520, 1.0));
    // A weak moon from behind him; the star itself lights only the valley.
    const moon = new THREE.DirectionalLight(0xffe3b8, 0.9);
    moon.position.set(-6, 9, 7);
    this.past.add(moon);
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 84),
      new THREE.ShaderMaterial({
        vertexShader: UV_VERT,
        fragmentShader: SKY_FRAG,
        depthWrite: false,
      }),
    );
    sky.position.set(0, 4, -66);
    this.past.add(sky);

    const rng = createRng(0x50).fork('memory-forest');
    this.buildStars(rng);
    this.buildLand(kit, rng);
    this.starGlow = this.buildStarlight();

    // The child keeps his colour: the one green thing in the picture.
    this.child = kit.compact('Grinch_Child', ['Child_Arm']);
    this.child.rotation.y = Math.PI;
    this.child.updateMatrixWorld(true);
    const arm = this.child.getObjectByName('Child_Arm');
    this.arm = arm ? hingeAtBase(arm) : null;
    this.past.add(this.child);

    const count = 260;
    for (let i = 0; i < count; i++) {
      this.flakes.push({
        x: rng.range(-9, 9),
        y: rng.range(-4, 8),
        z: rng.range(-16, 7),
        speed: rng.range(0.25, 0.55),
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.snow = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xf3e2c0,
        size: 0.07,
        map: softDotTexture(),
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    this.snow.frustumCulled = false;
    this.past.add(this.snow);

    this.santa = kit.compact('Santa');
    this.buildReflection(kit);
    room.add(this.santa, this.reflection);
    this.update(0);
  }

  /** Whether the past fills the picture at this time. */
  get inPast(): boolean {
    return this.time >= M.past && this.time < M.present;
  }

  /** Where the past is filmed from, for the z-fighting check. */
  static pastCameras(): THREE.Vector3[] {
    return MEMORY_I.shots
      .filter((s) => s.at >= M.past && s.at < M.present)
      .flatMap((s) => [s.pose, s.drift, s.portrait, s.portraitDrift])
      .flatMap((p) => (p ? [new THREE.Vector3(...p.position)] : []));
  }

  update(t: number): void {
    this.time = t;
    // The old globe wakes, sinks to an ember behind the past, and goes out with Santa.
    const wake = smoothstep(t, M.wake, M.wake + 1.3) * (1 - smoothstep(t, M.sleep, M.end - 0.2));
    this.oldGlobe.wake(wake * (0.94 + 0.06 * Math.sin(t * 5)));
    this.updateChild(t);
    this.updateSanta(t);
    const breath = 1 + Math.sin(t * 1.9) * 0.05;
    this.starGlow.scale.setScalar(9 * breath);
    this.star.rotation.z = Math.sin(t * 0.4) * 0.03;
    const attr = this.snow.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.flakes.forEach((f, i) => {
      // The wind carries the snow across him, out over the valley.
      const y = -4 + wrap(f.y + 4 - t * f.speed, 12);
      const x = -9 + wrap(f.x + 9 + t * 0.9 + Math.sin(t * 0.8 + i) * 0.15, 18);
      attr.setXYZ(i, x, y, f.z);
    });
    attr.needsUpdate = true;
  }

  private updateChild(t: number): void {
    const up = smoothstep(t, M.reach, M.reached);
    const down = smoothstep(t, M.lower, M.lowered);
    const k = up * (1 - down);
    if (this.arm) {
      // From his lap to the star, a tremble at the full stretch, and back.
      const tremble = k > 0.98 ? Math.sin(t * 13) * 0.018 : 0;
      this.arm.rotation.x = lerp(2.55, 0.82, k) + tremble;
      // Out to his side a little, towards the star.
      this.arm.rotation.z = lerp(0.12, 0.3, k);
      this.arm.scale.setScalar(1 + k * 0.08);
    }
    // He leans after his hand, then sinks a little lower than he sat before.
    this.child.rotation.x = -0.09 * k + 0.05 * down;
    this.child.scale.y = 1 + 0.03 * k - 0.05 * down + Math.sin(t * 1.7) * 0.006;
  }

  /** He looks at the star's empty place, bows his head, turns and walks off; the glass follows. */
  private updateSanta(t: number): void {
    const here = t >= M.present;
    this.santa.visible = here;
    this.reflection.visible = here;
    if (!here) return;
    const turn = smoothstep(t, M.turn, M.turn + 1.2);
    const walk = smoothstep(t, M.turn + 0.5, M.gone + 0.6);
    const bow = 0.06 * smoothstep(t, M.turn - 1.0, M.turn);
    const x = SANTA.x + walk * 1.5;
    const y = SANTA.y + Math.sin(t * 1.4) * 0.004 + Math.abs(Math.sin(walk * 9)) * 0.015;
    // Facing the glass and a little towards the star, then along the window to the right.
    const facing = -0.3 + turn * 1.8;
    this.reflection.rotation.set(bow, facing, 0);
    this.reflection.position.set(x, y, 2 * GLASS_Z - SANTA.z);
    this.santa.rotation.set(-bow, Math.PI - facing, 0);
    this.santa.position.set(x, y, SANTA.z);
    // The candle on his face, for the reflection alone: behind the glass, out of the room.
    this.oldGlobe.lendLight(this.candle.set(x - 0.45, 1.75, 2 * GLASS_Z - SANTA.z + 0.75), 1.1);
  }

  private buildReflection(kit: Kit): void {
    const skin = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 1,
      transparent: true,
      opacity: REFLECTION,
    });
    const figure = kit.compact('Santa');
    const depths: THREE.Mesh[] = [];
    figure.traverse((o) => {
      if (!isMesh(o)) return;
      o.material = skin;
      o.castShadow = false;
      o.receiveShadow = false;
      o.renderOrder = -1;
      // Depth first, so his beard does not show through his shoulders.
      const depth = new THREE.Mesh(
        o.geometry,
        new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }),
      );
      depth.renderOrder = -2;
      depths.push(depth);
    });
    figure.add(...depths);
    this.reflection.name = 'Santa_Reflection';
    this.reflection.add(figure);
  }

  private buildStars(rng: ReturnType<typeof createRng>): void {
    const count = 220;
    const at = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) at.set([rng.range(-45, 45), rng.range(0, 34), -64], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
    this.past.add(
      new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          color: 0xe8d2a4,
          size: 1.4,
          sizeAttenuation: false,
          fog: false,
          transparent: true,
          opacity: 0.7,
        }),
      ),
    );
  }

  /** The Ice Mountain round the ledge, and far below it the valley with the village. */
  private buildLand(kit: Kit, rng: ReturnType<typeof createRng>): void {
    const land = new THREE.Group();
    const put = (
      name: string,
      x: number,
      y: number,
      z: number,
      scale: number,
      turn = 0,
    ): THREE.Group => {
      const o = kit.clone(name);
      o.position.set(x, y, z);
      o.scale.setScalar(scale);
      o.rotation.y = turn;
      land.add(o);
      return o;
    };
    put('Memory_Ledge', 0, 0, 0, 1, Math.PI);
    put('Summit_Crown', -8.5, -4.5, -5, 2.7, 0.4);
    put('Summit_Crown', -13, -7, -16, 3.6, 2.1);
    put('Crag_B', -2.5, -0.3, 2.6, 1.1, 0.5);
    put('Crag_A', 2.3, -0.45, 2.9, 0.8, 1.9);

    const valley = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 70, 30, 14),
      new THREE.MeshStandardMaterial({ color: VALLEY_DARK, flatShading: true, roughness: 0.9 }),
    );
    const pos = valley.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setZ(i, rng.range(-0.35, 0.15));
    valley.rotation.x = -Math.PI / 2;
    valley.position.set(0, VALLEY_Y, -36);
    land.add(valley);
    for (const [x, z, r, h] of [
      [-20, -54, 17, 9],
      [34, -56, 18, 8],
      [2, -60, 15, 6],
    ] as const) {
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 8),
        new THREE.MeshStandardMaterial({ color: VALLEY_DARK, flatShading: true }),
      );
      hill.position.set(x, VALLEY_Y + h / 2 - 0.6, z);
      land.add(hill);
    }
    for (const [name, dx, dz, turn] of [
      ['House_A', -3.4, 1.5, 0.5],
      ['House_B', 0.4, -1.6, -0.2],
      ['House_C', 3.8, 1.2, -0.6],
      ['House_A', 6.2, -2.6, -0.9],
      ['House_B', -6.4, -2.2, 0.8],
    ] as const) {
      put(name, VILLAGE.x + dx, VALLEY_Y - 0.1, VILLAGE.z + dz, 1.15, turn);
    }
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(9, 19);
      put(
        rng.next() < 0.5 ? 'Fir_A' : 'Fir_B',
        VILLAGE.x + Math.cos(a) * r,
        VALLEY_Y - 0.2,
        VILLAGE.z + Math.sin(a) * r * 0.6,
        rng.range(0.8, 1.4),
      );
    }
    kit.bake(land);
    land.traverse((o) => {
      if (isMesh(o) && !(o.material as THREE.Material).name.endsWith('_glow')) yellow(o);
    });
    this.past.add(land);
  }

  /** The Guiding Star whole, its beam, and the patch of valley it reaches. */
  private buildStarlight(): THREE.Sprite {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 === 0 ? 1.15 : 0.45;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const core = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({
        color: 0xfff6dc,
        fog: false,
        transparent: true,
        depthWrite: false,
      }),
    );
    const glow = glowSprite(PALETTE.shard, 9, 0.95);
    glow.material.fog = false;
    this.star.add(glow, core);
    this.star.position.copy(STAR);

    const foot = new THREE.Vector3(VILLAGE.x, VALLEY_Y, VILLAGE.z);
    const down = foot.clone().sub(STAR);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, LIGHT_POOL * 0.86, down.length(), 40, 1, true),
      new THREE.ShaderMaterial({
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    beam.position.copy(STAR).addScaledVector(down, 0.5);
    beam.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      down.clone().negate().normalize(),
    );
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(LIGHT_POOL, 40),
      new THREE.ShaderMaterial({
        vertexShader: UV_VERT,
        fragmentShader: POOL_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(VILLAGE.x, VALLEY_Y + 0.4, VILLAGE.z);
    const warm = new THREE.PointLight(0xffd58c, 520, 22, 1.6);
    warm.position.set(VILLAGE.x, VALLEY_Y + 10, VILLAGE.z + 4);
    this.past.add(this.star, beam, pool, warm);
    return glow;
  }

  dispose(): void {
    this.oldGlobe.wake(0);
    for (const o of [this.santa, this.reflection]) {
      o.removeFromParent();
      disposeTree(o);
    }
    disposeTree(this.past);
    this.past.clear();
  }
}

function wrap(x: number, size: number): number {
  return ((x % size) + size) % size;
}

/** Fades a mesh's colours to those of an old photograph; the light and dark stay. */
function yellow(mesh: THREE.Mesh): void {
  const toned = (c: THREE.Color): THREE.Color => {
    const light = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
    return c.lerp(SEPIA.clone().multiplyScalar(light), YELLOWED);
  };
  const mat = mesh.material as THREE.MeshStandardMaterial;
  const colors = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!mat.vertexColors || !colors) {
    toned(mat.color);
    return;
  }
  const c = new THREE.Color();
  for (let i = 0; i < colors.count; i++) {
    toned(c.fromBufferAttribute(colors, i));
    colors.setXYZ(i, c.r, c.g, c.b);
  }
}

import * as THREE from 'three';
import { createRng } from '../core/rng';
import { shotPositions } from '../cutscene/memory';
import { M, MEMORY_I } from '../cutscene/memoryForest';
import { disposeTree } from '../render/dispose';
import { hingeAtBase, isMesh, type Kit } from '../render/kit';
import { softDotTexture } from '../render/softDot';
import type { MemoryPlace, MemoryRoom, MemoryStage } from './memoryStage';
import type { OldGlobe } from './oldGlobe';
import { guidingStar, NIGHT, pastSky, pastStars, wrap, yellow, type GuidingStar } from './pastLook';

const { smoothstep, lerp } = THREE.MathUtils;

/** The past, in its own coordinates: the child at the origin looks along -z. */
const STAR = new THREE.Vector3(16, 10.5, -50);
const VALLEY_Y = -8.5;
const VILLAGE = new THREE.Vector3(12.5, VALLEY_Y, -43);
/** Radius of the patch of valley the star lights; it ends well short of the ledge. */
const LIGHT_POOL = 11;
/** The snow no starlight falls on. */
const VALLEY_DARK = 0x59606e;
/** Where Santa stands at the window; the reflection is as far behind the glass as he is before it. */
const SANTA = new THREE.Vector3(0.58, 0.12, -1.35);
const GLASS_Z = -2.38;
const REFLECTION = 0.85;

/**
 * Memory I on stage (src/cutscene/memoryForest.ts): the old globe on the desk and Santa
 * with his reflection in the room's scene, and the past in a scene of its own. Everything is a function of
 * the cutscene time; `dispose` leaves the room as it was.
 */
export class ForestMemory implements MemoryStage {
  /** Fifty years ago. */
  private readonly past = new THREE.Scene();
  readonly places: readonly MemoryPlace[] = [
    {
      scene: this.past,
      cameras: shotPositions(MEMORY_I, M.past, M.present).map((p) => new THREE.Vector3(...p)),
    },
  ];
  private readonly oldGlobe: OldGlobe;
  private readonly child: THREE.Group;
  private readonly arm: THREE.Group | null;
  private readonly star: GuidingStar;
  private readonly snow: THREE.Points;
  private readonly flakes: { x: number; y: number; z: number; speed: number }[] = [];
  private readonly santa: THREE.Group;
  private readonly reflection = new THREE.Group();
  private readonly candle = new THREE.Vector3();
  private time = 0;

  constructor({ scene: room, kit, oldGlobe }: MemoryRoom) {
    this.oldGlobe = oldGlobe;
    this.past.background = new THREE.Color(NIGHT);
    this.past.fog = new THREE.Fog(NIGHT, 14, 95);
    this.past.add(new THREE.HemisphereLight(0xe2c79a, 0x4a3520, 1.0));
    // A weak moon from behind him; the star itself lights only the valley.
    const moon = new THREE.DirectionalLight(0xffe3b8, 0.9);
    moon.position.set(-6, 9, 7);
    this.past.add(moon);
    this.past.add(pastSky());

    const rng = createRng(0x50).fork('memory-forest');
    this.past.add(pastStars(rng));
    this.buildLand(kit, rng);
    this.star = guidingStar(STAR, VILLAGE, LIGHT_POOL);
    this.past.add(this.star.root);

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

  get place(): MemoryPlace | null {
    const inPast = this.time >= M.past && this.time < M.present;
    return inPast ? (this.places[0] ?? null) : null;
  }

  update(t: number): void {
    this.time = t;
    // The old globe wakes, sinks to an ember behind the past, and goes out with Santa.
    const wake = smoothstep(t, M.wake, M.wake + 1.3) * (1 - smoothstep(t, M.sleep, M.end - 0.2));
    this.oldGlobe.wake(wake * (0.94 + 0.06 * Math.sin(t * 5)));
    this.updateChild(t);
    this.updateSanta(t);
    this.star.shimmer(t);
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

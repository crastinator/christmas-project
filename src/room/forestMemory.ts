import * as THREE from 'three';
import { createRng } from '../core/rng';
import { shotPositions } from '../cutscene/memory';
import { M, MEMORY_I } from '../cutscene/memoryForest';
import { disposeTree } from '../render/dispose';
import { isMesh, type Kit } from '../render/kit';
import type { MemoryPlace, MemoryRoom, MemoryStage } from './memoryStage';
import type { OldGlobe } from './oldGlobe';
import { guidingStar, pastStars, type GuidingStar } from './pastLook';
import { greenChild, iceMountain, pastNight, PastSnow, yellowLand } from './pastScene';
import { addValley, STAR, VILLAGE } from './valley';

const { smoothstep, lerp } = THREE.MathUtils;

/** Radius of the patch of valley the star lights; it ends well short of the ledge. */
const LIGHT_POOL = 11;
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
  private readonly past = pastNight();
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
  private readonly snow: PastSnow;
  private readonly santa: THREE.Group;
  private readonly reflection = new THREE.Group();
  private readonly candle = new THREE.Vector3();
  private time = 0;

  constructor({ scene: room, kit, oldGlobe }: MemoryRoom) {
    this.oldGlobe = oldGlobe;
    const rng = createRng(0x50).fork('memory-forest');
    this.past.add(pastStars(rng));
    this.buildLand(kit, rng);
    this.star = guidingStar(STAR, VILLAGE, LIGHT_POOL);
    this.past.add(this.star.root);

    // The one green thing in the picture.
    const child = greenChild(kit);
    this.child = child.root;
    this.arm = child.arm;
    this.past.add(this.child);
    this.snow = new PastSnow(rng);
    this.past.add(this.snow.points);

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
    this.snow.update(t);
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
    const land = iceMountain(kit);
    addValley(kit, land, rng);
    yellowLand(kit, land);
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

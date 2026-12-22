import * as THREE from 'three';
import { createRng, type Rng } from '../core/rng';
import { shotPositions } from '../cutscene/memory';
import { M, MEMORY_II } from '../cutscene/memoryLakes';
import { disposeTree } from '../render/dispose';
import { isMesh, type Kit } from '../render/kit';
import { armReach } from './armReach';
import { ChildLetter, LETTER_LINES } from './childLetter';
import { DeskDrawer } from './deskDrawer';
import type { MemoryPlace, MemoryRoom, MemoryStage } from './memoryStage';
import type { OldGlobe } from './oldGlobe';
import { guidingStar, pastStars, yellow, type GuidingStar } from './pastLook';
import {
  greenChild,
  iceMountain,
  pastNight,
  PastSnow,
  placed,
  village,
  yellowLand,
} from './pastScene';

const { smoothstep, lerp, clamp } = THREE.MathUtils;

/** The past, in its own coordinates: the child at the origin looks along -z. */
const STAR = new THREE.Vector3(16, 10.5, -50);
const VALLEY_Y = -8.5;
/** Where the star's light falls: beyond the lakes, short of the mountain. */
const LIT = new THREE.Vector3(12.5, VALLEY_Y + 0.2, -47);
const LIT_RADIUS = 10;
/** The valley's snow rises this far; the star's pool of light must lie above it, or it shows holes. */
const SNOW_TOP = 0.5;
const SNOW = 0x7a8290;
const ICE = 0x2a343f;
/** The frozen lakes: middle x, z and half-axes. */
const LAKES = [
  [4, -19, 14, 9],
  [-15, -31, 8, 5],
  [22, -33, 9, 4.5],
] as const;

/** The top of the stone he writes on, and the letter on it. */
const STONE = new THREE.Vector3(0, 0.15, -0.6);
const ON_STONE = new THREE.Vector3(0.1, 0.152, -0.45);
const CANDLE = new THREE.Vector3(0.31, 0.15, -0.66);
const LETTER_SCALE = 0.9;
const PAPER_GLOW = 0.3;
/** From the hand to the middle of the letter it holds by the lower edge. */
const GRIP = 0.1;
const CHILD_ARM = 0.35;
/** The hand on the pen, from its nib. */
const PEN_HOLD = new THREE.Vector3(0.025, 0.06, 0.055);
/** Where he lays it down. */
const PEN_LAID = new THREE.Vector3(0.32, 0.165, -0.42);
/** The hand with the letter over his head. */
const ALOFT = new THREE.Vector3(0.23, 0.76, -0.12);
/** Where the wind takes it, after his hand. */
const FLIGHT = [
  [0.75, 1.5, -1.6],
  [1.9, 0.3, -5],
  [4.0, -3.0, -10],
  [8.4, -4.6, -16],
  [12.7, -3.2, -23],
  [15.2, 1.8, -31],
  [12.6, 6.6, -36],
] as const;

/** Santa sits at his desk, turned a little to the drawer; the model stands, so it is sunk. */
const SANTA = new THREE.Vector3(2.14, -0.35, -0.02);
const SANTA_TURN = Math.PI + 0.05;
/** His left shoulder in the model, and how far down the arm the mitten holds. */
const SHOULDER = new THREE.Vector3(0.27, 1.3, 0.02);
const SANTA_ARM = 0.6;
/** Where his hand rests before he reaches for the knob. */
const DESK_EDGE = new THREE.Vector3(1.98, 0.84, -0.5);
const OVER_DRAWER = new THREE.Vector3(1.5, 1.05, -0.2);

/**
 * Memory II on stage (src/cutscene/memoryLakes.ts): the past on the ledge in a scene of its own,
 * Santa at his desk in the room's. Everything is a function of the cutscene time; `dispose` leaves
 * the room as it was.
 */
export class LakesMemory implements MemoryStage {
  /** Fifty years ago. */
  private readonly past = pastNight();
  readonly places: readonly MemoryPlace[] = [
    {
      scene: this.past,
      cameras: shotPositions(MEMORY_II, M.past, M.present).map((p) => new THREE.Vector3(...p)),
    },
  ];
  private readonly oldGlobe: OldGlobe;
  private readonly child: THREE.Group;
  private readonly arm: THREE.Group | null;
  private readonly star: GuidingStar;
  private readonly snow: PastSnow;
  private readonly letter: ChildLetter;
  /** The letter's paper, brighter the further it is. */
  private sheet: THREE.MeshStandardMaterial | null = null;
  private readonly quill: THREE.Group;
  private readonly flame: THREE.Object3D | undefined;
  private readonly candle = new THREE.PointLight(0xffb45a, 0, 5, 1.6);
  private readonly flight: THREE.CatmullRomCurve3;

  /** What stands in the room, taken out again in `dispose`. */
  private readonly study = new THREE.Group();
  private readonly santa: THREE.Group;
  private readonly santaArm = new THREE.Group();
  private readonly drawer: DeskDrawer;
  private readonly kept: ChildLetter;

  private readonly hand = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private time = 0;

  constructor({ scene: room, kit, oldGlobe }: Pick<MemoryRoom, 'scene' | 'kit' | 'oldGlobe'>) {
    this.oldGlobe = oldGlobe;
    const rng = createRng(0x51).fork('memory-lakes');
    this.past.add(pastStars(rng));
    this.buildLand(kit, rng);
    this.star = guidingStar(STAR, LIT, LIT_RADIUS);
    this.past.add(this.star.root);

    // The one green thing in the picture.
    const child = greenChild(kit);
    this.child = child.root;
    this.arm = child.arm;
    this.snow = new PastSnow(rng);
    this.letter = new ChildLetter(kit, true);
    // Bright on its way: the wind and the far light carry it.
    this.letter.root.traverse((o) => {
      if (!isMesh(o)) return;
      const mat = o.material as THREE.MeshStandardMaterial;
      mat.fog = false;
      if (mat.name !== 'paper') return;
      mat.emissive.copy(mat.color);
      this.sheet = mat;
    });
    this.quill = kit.compact('Quill');
    const stub = kit.compact('Candle_Stub', ['Candle_Stub_Flame']);
    this.flame = stub.getObjectByName('Candle_Stub_Flame');
    stub.position.copy(CANDLE);
    this.candle.position.copy(CANDLE).add(new THREE.Vector3(0.02, 0.2, 0.03));
    this.past.add(this.child, this.snow.points, this.letter.root, this.quill, stub, this.candle);
    this.flight = new THREE.CatmullRomCurve3([
      ALOFT.clone().setY(ALOFT.y + GRIP),
      ...FLIGHT.map((p) => new THREE.Vector3(...p)),
    ]);

    this.santa = kit.compact('Santa');
    this.santaArm.add(kit.compact('Santa_Arm'));
    this.drawer = new DeskDrawer(kit);
    this.kept = new ChildLetter(kit, false);
    this.age(this.kept.root);
    this.kept.root.scale.setScalar(0.78);
    this.kept.root.position.x = -0.05;
    // The way he laid it in, the seal at the back, clear of his hand.
    this.kept.root.rotation.y = Math.PI + 0.14;
    this.kept.write(LETTER_LINES, true);
    this.drawer.inside.add(this.kept.root);
    this.study.add(this.santa, this.santaArm, this.drawer.root);
    room.add(this.study);
    this.update(0);
  }

  get place(): MemoryPlace | null {
    const inPast = this.time >= M.past && this.time < M.present;
    return inPast ? (this.places[0] ?? null) : null;
  }

  update(t: number): void {
    this.time = t;
    const wake = smoothstep(t, M.wake, M.wake + 1.3) * (1 - smoothstep(t, M.sleep, M.end - 0.3));
    this.oldGlobe.wake(wake * (0.94 + 0.06 * Math.sin(t * 5)));
    this.updateChild(t);
    this.star.shimmer(t);
    // The gust that takes the letter takes the snow with it.
    this.snow.update(t, 5 * smoothstep(t, M.gust, M.gust + 2.4));
    this.updateSanta(t);
  }

  /** He writes; then he puts the pen down, lifts the letter over his head and lets it go. */
  private updateChild(t: number): void {
    const written = LETTER_LINES * clamp((t - M.past) / (M.lift - 0.3 - M.past), 0, 1);
    const writing = 1 - smoothstep(t, M.lift - 0.2, M.lift + 0.3);
    const up = smoothstep(t, M.lift + 0.3, M.lifted);
    const gone = t >= M.release;
    this.letter.write(written, t >= M.lift);

    // Bent over the stone, then stretched after the letter.
    this.child.rotation.x = lerp(-0.34, -0.02, up);
    this.child.scale.y = 1 + 0.06 * up + Math.sin(t * 1.7) * 0.006;
    this.child.updateMatrixWorld(true);

    const letter = this.letter.root;
    const tug = smoothstep(t, M.gust - 0.5, M.release) * (gone ? 0 : 1);
    if (gone) this.fly(t - M.release);
    else {
      letter.scale.setScalar(LETTER_SCALE);
      if (this.sheet) this.sheet.emissiveIntensity = PAPER_GLOW;
      letter.rotation.set(up * (Math.PI / 2 - 0.12), 0.1 * (1 - up), 0);
      letter.rotation.x += tug * Math.sin(t * 21) * 0.13;
      letter.rotation.z = tug * Math.sin(t * 17) * 0.1;
      this.hand.lerpVectors(this.aim.set(0.12, 0.17, -0.31), ALOFT, up);
      // Out to his side on the way up, past his head.
      this.hand.x += Math.sin(up * Math.PI) * 0.09;
      this.hand.z -= Math.sin(up * Math.PI) * 0.12;
      letter.position
        .copy(this.aim.set(0, 0, -GRIP).applyEuler(letter.rotation))
        .add(this.hand)
        .lerp(ON_STONE, 1 - smoothstep(up, 0, 0.12));
    }
    letter.updateMatrixWorld(true);

    // The pen runs along the lines, then lies beside them.
    this.letter.pen(Math.min(written, LETTER_LINES - 0.001), this.aim);
    const laid = 1 - writing;
    this.quill.position.copy(this.aim);
    this.quill.position.y += 0.006 + Math.abs(Math.sin(t * 9)) * 0.004;
    this.quill.position.lerp(PEN_LAID, laid);
    this.quill.rotation.set(
      lerp(0.5, -1.45, laid),
      0.4 * laid,
      (-0.45 + Math.sin(t * 9) * 0.05) * writing,
    );
    if (!this.arm) return;
    if (gone) {
      // His hand stays up, a little lower with every moment.
      this.hand.copy(ALOFT);
      this.hand.y -= 0.03 * smoothstep(t, M.release + 1.5, M.present);
      this.hand.y += Math.sin(t * 13) * 0.004;
    } else if (writing > 0) {
      this.aim.add(PEN_HOLD);
      this.hand.lerpVectors(this.hand, this.aim, writing);
    }
    armReach(this.arm, this.child.worldToLocal(this.hand), CHILD_ARM);
    this.lightCandle(t);
  }

  private lightCandle(t: number): void {
    const lit = 1 - smoothstep(t, M.gust, M.gust + 0.35);
    const flicker = 1 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17.3) * 0.06;
    this.candle.intensity = 0.55 * lit * flicker;
    if (!this.flame) return;
    this.flame.visible = lit > 0.02;
  }

  /** The letter on the wind, `s` seconds after it left his hand. */
  private fly(s: number): void {
    const u = clamp(s / (M.far - M.release), 0, 1);
    const letter = this.letter.root;
    // Snatched away, then carried.
    this.flight.getPoint(u ** 0.85, letter.position);
    // Far off the ink would only darken the small bright sheet.
    this.letter.write(LETTER_LINES * (1 - smoothstep(u, 0.2, 0.45)), u < 0.45);
    // One turn over as it leaves him, then it sways with its face to us.
    letter.rotation.set(
      Math.PI / 2 - 0.12 + Math.PI * 2 * smoothstep(s, 0, 1.6) + Math.sin(s * 3.1) * 0.35,
      Math.sin(s * 1.9) * 0.4,
      Math.sin(s * 2.6) * 0.8,
    );
    letter.scale.setScalar(lerp(LETTER_SCALE, 5.5, u));
    if (this.sheet) this.sheet.emissiveIntensity = lerp(PAPER_GLOW, 0.95, smoothstep(u, 0, 0.4));
  }

  /** He pulls the drawer out, reaches for the letter, stops, and shuts it again. */
  private updateSanta(t: number): void {
    this.study.visible = t >= M.present;
    if (!this.study.visible) return;
    const open = smoothstep(t, M.pull, M.pulled) * (1 - smoothstep(t, M.push, M.shut));
    this.drawer.open(open);
    const holds = smoothstep(t, M.present + 0.6, M.pull);
    const wants = smoothstep(t, M.reach, M.reached) * (1 - smoothstep(t, M.back, M.push - 0.1));
    // He leans to the drawer to take the knob, and sits back as it comes.
    const lean = 0.2 * holds * (1 - open) + 0.1 * wants - 0.05;
    this.santa.position.copy(SANTA);
    this.santa.position.y += Math.sin(t * 1.4) * 0.004;
    this.santa.rotation.set(lean, SANTA_TURN, 0, 'YXZ');
    this.santa.updateMatrixWorld(true);
    this.santaArm.position.copy(this.santa.localToWorld(this.aim.copy(SHOULDER)));

    // From the edge of the desk to the knob.
    this.drawer.knob(this.hand);
    this.hand.z += 0.03;
    this.hand.lerp(this.aim.copy(DESK_EDGE), 1 - holds);
    // Above the letter, not on it.
    this.drawer.inside.getWorldPosition(this.aim);
    this.aim.y += 0.17;
    this.hand.lerp(this.aim, wants * 0.8);
    this.hand.y += Math.sin(wants * Math.PI) * 0.07;
    armReach(this.santaArm, this.hand, SANTA_ARM, Math.PI / 2);

    // The globe's light helps the candle over the open drawer, and goes home with the camera.
    const away = 1 - smoothstep(t, M.leave, M.leave + 1);
    this.oldGlobe.lendLight(this.aim.copy(OVER_DRAWER), 0.7, away);
  }

  /** Fifty years in a drawer. */
  private age(letter: THREE.Object3D): void {
    letter.traverse((o) => {
      if (!isMesh(o) || o.name === 'Letter_Seal') return;
      const mat = o.material as THREE.MeshStandardMaterial;
      mat.color.multiply(new THREE.Color(0.93, 0.78, 0.5));
    });
  }

  /** The valley under the ledge: snow, dark ice, reeds, a boat frozen in, hills with firs. */
  private buildLand(kit: Kit, rng: Rng): void {
    const land = iceMountain(kit);
    land.add(placed(kit, 'Writing_Stone', STONE.x, STONE.y, STONE.z, 1));

    const shore = (x: number, z: number): number =>
      Math.min(...LAKES.map(([cx, cz, rx, rz]) => Math.hypot((x - cx) / rx, (z - cz) / rz)));
    const valley = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 70, 110, 46),
      new THREE.MeshStandardMaterial({ color: SNOW, flatShading: true, roughness: 0.9 }),
    );
    valley.rotation.x = -Math.PI / 2;
    valley.position.set(0, VALLEY_Y, -36);
    const pos = valley.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const d = shore(pos.getX(i), valley.position.z - pos.getY(i));
      const bank = smoothstep(d, 0.85, 1.15);
      pos.setZ(i, lerp(-1.2, rng.range(0.1, SNOW_TOP), bank));
    }
    land.add(valley);
    for (const [x, z, r, h] of [
      [-20, -56, 17, 9],
      [38, -56, 18, 9],
      [6, -64, 15, 6],
      [-32, -36, 12, 6],
    ] as const) {
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 8),
        new THREE.MeshStandardMaterial({ color: SNOW, flatShading: true }),
      );
      hill.position.set(x, VALLEY_Y + h / 2 - 0.6, z);
      land.add(hill);
    }
    for (const [cx, cz, rx, rz] of LAKES) {
      for (let i = 0; i < rx; i++) {
        const a = rng.range(0, Math.PI * 2);
        const k = rng.range(0.93, 1.02);
        const x = cx + Math.cos(a) * rx * k;
        const z = cz + Math.sin(a) * rz * k;
        land.add(placed(kit, 'Reeds', x, VALLEY_Y - 0.05, z, rng.range(1.2, 1.9), a));
      }
    }
    land.add(placed(kit, 'Boat', 1.5, VALLEY_Y - 0.02, -14.5, 1.7, 0.9));
    land.add(village(kit, LIT.x, VALLEY_Y + 0.1, LIT.z + 4));
    for (let i = 0; i < 90; i++) {
      const x = rng.range(-38, 44);
      const z = rng.range(-58, -8);
      const scale = rng.range(0.8, 1.5);
      const kind = rng.next() < 0.5 ? 'Fir_A' : 'Fir_B';
      if (shore(x, z) < 1.25 || Math.hypot(x - LIT.x, z - LIT.z - 4) < 9) continue;
      land.add(placed(kit, kind, x, VALLEY_Y, z, scale));
    }
    yellowLand(kit, land);
    this.past.add(land);

    const ice = new THREE.Group();
    for (const [cx, cz, rx, rz] of LAKES) {
      const sheet = new THREE.Mesh(
        new THREE.CircleGeometry(1.2, 40),
        new THREE.MeshStandardMaterial({ color: ICE, roughness: 0.32 }),
      );
      sheet.scale.set(rx, rz, 1);
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.set(cx, VALLEY_Y - 0.1, cz);
      yellow(sheet);
      ice.add(sheet);
    }
    this.past.add(ice);
  }

  dispose(): void {
    this.oldGlobe.wake(0);
    this.study.removeFromParent();
    disposeTree(this.study);
    disposeTree(this.past);
    this.past.clear();
  }
}

import * as THREE from 'three';
import { hingeAt, isMesh, type Kit } from '../render/kit';

const { lerp } = THREE.MathUtils;

/** Joints of the kit's Grinch, metres, front +z (grinch_body, grinch_head in art/blender/kit.py). */
const HIP = { stand: 0.55, sit: 0.46 } as const;
const NECK = new THREE.Vector3(0, 0.8, 0.1);
const SHOULDER = new THREE.Vector3(0.21, 0.62, 0.05);
const UPPER = 0.42;
/** From the elbow to the palm. */
const FOREARM = 0.4;
const EYE = new THREE.Vector3(0.068, 0.215, 0.125);

const EYE_GLOW = 0.45;

const SIDES = [
  { tag: 'L', sign: 1 },
  { tag: 'R', sign: -1 },
] as const;

/** What his face says. All zero: tired, the lids half down. */
export interface GrinchFace {
  /** -1 squinting shut .. 1 wide open. */
  eyes: number;
  /** 0 heavy brows .. 1 raised in the middle: touched. */
  brows: number;
  /** 0 ears drooping .. 1 pricked up. */
  ears: number;
  /** 0 a flat mouth .. 1 the corners just lifted. */
  mouth: number;
  /** Where the eyes look: to his left, and up; -1..1. */
  lookX: number;
  lookY: number;
}

interface Arm {
  upper: THREE.Object3D;
  fore: THREE.Object3D;
  sign: number;
}

/**
 * The grown Grinch, whole at last (docs/ISTORIJA.md K14): two bodies (standing, sitting), a head
 * whose face can change, and arms with elbows. Faces +z in his own space. Presentation only.
 */
export class GrinchFigure {
  readonly root = new THREE.Group();
  /** Everything above the feet; the bow of his back turns it. */
  private readonly trunk = new THREE.Group();
  private readonly stand: THREE.Group;
  private readonly sit: THREE.Group;
  private readonly head = new THREE.Group();
  private readonly gaze: THREE.Object3D[] = [];
  private readonly face: Record<'Lid' | 'Brow' | 'Ear' | 'Mouth', THREE.Group[]> = {
    Lid: [],
    Brow: [],
    Ear: [],
    Mouth: [],
  };
  private readonly arms: Record<'left' | 'right', Arm>;
  private hip: number = HIP.stand;

  constructor(kit: Kit) {
    this.stand = kit.compact('Grinch_Stand');
    this.sit = kit.compact('Grinch_Sit');
    const hinges = {
      Lid: EYE,
      Brow: new THREE.Vector3(0.072, 0.292, 0.15),
      Ear: new THREE.Vector3(0.125, 0.27, -0.02),
      Mouth: new THREE.Vector3(0, 0.083, 0.181),
    } as const;
    const kinds = Object.keys(hinges) as (keyof typeof hinges)[];
    const eyes = ['Grinch_Gaze', 'Grinch_Eyes'];
    const head = kit.compact('Grinch_Head', [
      ...eyes,
      ...kinds.flatMap((kind) => SIDES.map(({ tag }) => `Grinch_${kind}_${tag}`)),
    ]);
    for (const kind of kinds) {
      for (const { tag, sign } of SIDES) {
        const part = head.getObjectByName(`Grinch_${kind}_${tag}`);
        const at = hinges[kind].clone();
        at.x *= sign;
        if (part) this.face[kind].push(hingeAt(part, at));
      }
    }
    for (const name of eyes) {
      const part = head.getObjectByName(name);
      if (part) this.gaze.push(hingeAt(part, new THREE.Vector3()));
      // A glint in the dark of the cave, not lamps: close up, the pupils must show.
      part?.traverse((o) => {
        if (isMesh(o)) (o.material as THREE.MeshStandardMaterial).emissiveIntensity = EYE_GLOW;
      });
    }
    this.head.add(head);
    const arm = (sign: number): Arm => {
      const upper = kit.compact('Grinch_Arm');
      const fore = kit.compact('Grinch_Forearm');
      // The model is a left hand.
      upper.scale.x = fore.scale.x = sign;
      this.trunk.add(upper, fore);
      return { upper, fore, sign };
    };
    this.arms = { left: arm(1), right: arm(-1) };
    this.trunk.add(this.stand, this.sit, this.head);
    this.root.add(this.trunk);
    this.seat(false);
  }

  /** On his feet, or on a stool. */
  seat(sitting: boolean): void {
    this.hip = sitting ? HIP.sit : HIP.stand;
    this.stand.visible = !sitting;
    this.sit.visible = sitting;
    this.head.position.copy(NECK).setY(this.hip + NECK.y);
  }

  /** Bends him forward by `lean`; the head nods by `nod` and turns to his left by `turn`. */
  pose(lean: number, nod: number, turn: number): void {
    this.trunk.rotation.x = lean;
    this.head.rotation.set(nod, turn, 0, 'YXZ');
    this.root.updateMatrixWorld(true);
  }

  express(f: GrinchFace): void {
    for (const g of this.gaze) g.position.set(f.lookX * 0.011, f.lookY * 0.009, 0);
    this.face.Lid.forEach((lid) => {
      lid.rotation.x = -0.62 * f.eyes;
    });
    this.face.Brow.forEach((brow, i) => {
      const sign = SIDES[i]?.sign ?? 1;
      // The inner ends rise when he is touched; tired, they hang level over the eyes.
      brow.rotation.z = sign * lerp(0.06, -0.42, f.brows);
      brow.position.y = 0.292 + lerp(-0.012, 0.012, f.brows) + Math.min(0, f.eyes) * 0.014;
    });
    this.face.Ear.forEach((ear, i) => {
      ear.rotation.z = -(SIDES[i]?.sign ?? 1) * lerp(0.75, 0.0, f.ears);
    });
    this.face.Mouth.forEach((half, i) => {
      half.rotation.z = (SIDES[i]?.sign ?? 1) * lerp(-0.1, 0.24, f.mouth);
    });
  }

  /**
   * The palm of a hand to `target` (world space), or as near as the arm allows, the elbow out to
   * `pole` (his own space). `palm`: where the palm faces, his own space. Call after `pose`.
   */
  reach(
    side: 'left' | 'right',
    target: THREE.Vector3,
    pole = DOWN_BACK,
    palm: THREE.Vector3 = FORWARD,
  ): void {
    const { upper, fore, sign } = this.arms[side];
    const from = shoulder.copy(SHOULDER);
    from.x *= sign;
    from.y += this.hip;
    const way = hand.copy(target);
    this.trunk.worldToLocal(way).sub(from);
    const d = THREE.MathUtils.clamp(way.length(), 0.2, UPPER + FOREARM - 0.005);
    way.normalize();
    const cos = (UPPER * UPPER + d * d - FOREARM * FOREARM) / (2 * UPPER * d);
    const a = Math.acos(THREE.MathUtils.clamp(cos, -1, 1));
    bendWay.set(pole.x * sign, pole.y, pole.z);
    bendWay.addScaledVector(way, -bendWay.dot(way)).normalize();
    elbow
      .copy(from)
      .addScaledVector(way, Math.cos(a) * UPPER)
      .addScaledVector(bendWay, Math.sin(a) * UPPER);
    wrist.copy(from).addScaledVector(way, d);
    along(upper, from, elbow, palm);
    along(fore, elbow, wrist, palm);
  }

  /** A hand to a place given in his own space, which moves with him: at his side, on his knee. */
  rest(side: 'left' | 'right', at: THREE.Vector3): void {
    goal.copy(at);
    if (side === 'right') goal.x *= -1;
    this.reach(side, this.trunk.localToWorld(goal), DOWN_BACK, INWARD);
  }

  /** From resting at `at` (k = 0) to `target` in world space (k = 1); the elbow and palm turn too. */
  raise(
    side: 'left' | 'right',
    at: THREE.Vector3,
    target: THREE.Vector3,
    k: number,
    pole: THREE.Vector3,
    palm: THREE.Vector3,
  ): void {
    goal.copy(at);
    if (side === 'right') goal.x *= -1;
    this.trunk.localToWorld(goal).lerp(target, k);
    this.reach(
      side,
      goal,
      poleNow.lerpVectors(DOWN_BACK, pole, k),
      palmNow.lerpVectors(INWARD, palm, k),
    );
  }
}

/** Lays a limb modelled upwards from its joint along `from`..`to`, its palm towards `palm`. */
function along(
  limb: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
  palm: THREE.Vector3,
): void {
  up.copy(to).sub(from).normalize();
  front.copy(palm).addScaledVector(up, -palm.dot(up));
  if (front.lengthSq() < 1e-4) front.set(0, 1, 0).addScaledVector(up, -up.y);
  front.normalize();
  limb.position.copy(from);
  limb.quaternion.setFromRotationMatrix(basis.makeBasis(across.crossVectors(up, front), up, front));
}

/** Elbow directions for his left arm; `reach` mirrors them. */
const DOWN_BACK = new THREE.Vector3(0.6, -0.6, -0.5);
const FORWARD = new THREE.Vector3(0, 0, 1);
const INWARD = new THREE.Vector3(0, 0.3, -1);

const shoulder = new THREE.Vector3();
const hand = new THREE.Vector3();
const goal = new THREE.Vector3();
const poleNow = new THREE.Vector3();
const palmNow = new THREE.Vector3();
const bendWay = new THREE.Vector3();
const elbow = new THREE.Vector3();
const wrist = new THREE.Vector3();
const up = new THREE.Vector3();
const front = new THREE.Vector3();
const across = new THREE.Vector3();
const basis = new THREE.Matrix4();

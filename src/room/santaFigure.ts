import * as THREE from 'three';
import { isMesh, type Kit } from '../render/kit';
import { Jointed, type Joint } from './jointed';

/** Santa's shoulders and arms in the kit's units (Santa, Santa_Arm in art/blender/kit.py). */
const SHOULDER = new THREE.Vector3(0.3, 1.3, 0.02);
const UPPER = 0.27;
/** From the elbow to the palm of the mitten. */
const FOREARM = 0.35;
/** The kit's arm, a little longer: he has to reach across a desk. */
const ARM = 1.15;
/** Where a hand with nothing to do hangs, from the shoulder. */
const HANGING = new THREE.Vector3(0.09, -0.68, 0.08);

export type Side = 'left' | 'right';

interface Arm {
  root: THREE.Object3D;
  mesh: Jointed;
  elbow: Joint;
  sign: 1 | -1;
}

/**
 * Santa for the scenes where his hands matter: he bows from the waist and the neck, and his
 * hands reach given places with an elbow in between. Faces +z in his own space.
 */
export class SantaFigure {
  readonly root = new THREE.Group();
  private readonly waist: Joint = { from: 0.8, to: 1.12, at: 0.95, angle: 0 };
  private readonly neck: Joint = { from: 1.42, to: 1.6, at: 1.5, angle: 0, turn: 0 };
  private readonly body: Jointed;
  private readonly arms: Record<Side, Arm>;

  /** `face`: with eyes, for the finale, the one scene that shows him from the front. */
  constructor(kit: Kit, face = false) {
    const body = kit.compact('Santa');
    if (face) body.add(kit.compact('Santa_Face'));
    this.body = new Jointed(body, [this.neck, this.waist]);
    this.arms = { left: makeArm(kit, 1), right: makeArm(kit, -1) };
    this.root.add(body, this.arms.left.root, this.arms.right.root);
  }

  /** Bends him: `lean` from the waist, `bow` and `look` of the head (look > 0 to his left). */
  pose(lean: number, bow: number, look: number): void {
    this.waist.angle = lean;
    this.neck.angle = bow;
    this.neck.turn = look;
    this.body.update();
    this.root.updateMatrixWorld(true);
  }

  /**
   * The palm of a hand to `target` (world space), or as near as the arm allows; `k` 0..1 brings it
   * there from hanging at his side. Call after `pose`.
   */
  reach(side: Side, target: THREE.Vector3, k: number): void {
    const arm = this.arms[side];
    const shoulder = this.body.bend(from.copy(SHOULDER).setX(SHOULDER.x * arm.sign));
    const hang = rest
      .copy(HANGING)
      .setX(HANGING.x * arm.sign)
      .add(shoulder);
    const hand = this.root.worldToLocal(to.copy(target));
    const way = hand.lerpVectors(hang, hand, k).sub(shoulder);
    const d = THREE.MathUtils.clamp(way.length() / ARM, 0.2, UPPER + FOREARM - 0.004);
    way.normalize();
    // The elbow bends down and outwards.
    const sideways = out.set(arm.sign * 0.75, -1, -0.25).addScaledVector(way, -out.dot(way));
    sideways.normalize();
    const cosA = (UPPER * UPPER + d * d - FOREARM * FOREARM) / (2 * UPPER * d);
    const a = Math.acos(THREE.MathUtils.clamp(cosA, -1, 1));
    const cosE = (UPPER * UPPER + FOREARM * FOREARM - d * d) / (2 * UPPER * FOREARM);
    arm.elbow.angle = Math.PI - Math.acos(THREE.MathUtils.clamp(cosE, -1, 1));
    arm.mesh.update();
    // The model points along +y and its elbow turns y towards +z: the upper arm goes along
    // `up`, and +z is the way the forearm turns, away from the elbow's side.
    const up = way.clone().multiplyScalar(Math.cos(a)).addScaledVector(sideways, Math.sin(a));
    const fore = way.addScaledVector(up, -way.dot(up));
    if (fore.lengthSq() < 1e-6) fore.copy(sideways).negate();
    fore.normalize();
    const across = new THREE.Vector3().crossVectors(up, fore);
    arm.root.quaternion.setFromRotationMatrix(basis.makeBasis(across, up, fore));
    arm.root.position.copy(shoulder);
  }
}

function makeArm(kit: Kit, sign: 1 | -1): Arm {
  const root = kit.compact('Santa_Arm');
  root.scale.setScalar(ARM);
  const elbow: Joint = { from: UPPER - 0.07, to: UPPER + 0.07, at: UPPER, angle: 0 };
  root.traverse((o) => {
    // The thumb inwards on either hand.
    if (isMesh(o) && sign === 1) o.geometry.rotateY(Math.PI);
  });
  return { root, mesh: new Jointed(root, [elbow]), elbow, sign };
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const rest = new THREE.Vector3();
const out = new THREE.Vector3();
const basis = new THREE.Matrix4();

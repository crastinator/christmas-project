import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const dir = new THREE.Vector3();

/**
 * Points an arm that hangs in its parent at the shoulder and is modelled straight up (Child_Arm,
 * Santa_Arm) so that its hand, `length` along it, is at `hand` (in the parent's space). The sleeve
 * takes up the small difference in length.
 */
export function armReach(arm: THREE.Object3D, hand: THREE.Vector3, length: number, roll = 0): void {
  dir.copy(hand).sub(arm.position);
  arm.scale.set(1, dir.length() / length, 1);
  arm.quaternion.setFromUnitVectors(UP, dir.normalize());
  arm.rotateY(roll);
}

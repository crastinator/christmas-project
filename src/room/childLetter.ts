import * as THREE from 'three';
import { isMesh, type Kit } from '../render/kit';
import { yellow } from './pastLook';

interface InkLine {
  node: THREE.Object3D;
  at: THREE.Vector3;
  scaleX: number;
  /** Half of the line, from its middle to its right end. */
  half: THREE.Vector3;
}

/** How many lines he writes (kit.py's Letter_Line_1..4). */
export const LETTER_LINES = 4;

/** The small green child's letter: it is written line by line and closed with a seal. */
export class ChildLetter {
  readonly root: THREE.Group;
  private readonly lines: InkLine[] = [];
  private readonly seal: THREE.Object3D | undefined;

  /** `faded`: in the colours of an old photograph. */
  constructor(kit: Kit, faded: boolean) {
    this.root = kit.clone('Child_Letter');
    this.root.traverse((o) => {
      if (faded && isMesh(o)) yellow(o);
    });
    for (let i = 1; i <= LETTER_LINES; i++) {
      const node = this.root.getObjectByName(`Letter_Line_${i}`);
      if (!node || !isMesh(node)) continue;
      // Quantization puts a node's origin in the middle of its mesh.
      node.geometry.computeBoundingBox();
      const box = node.geometry.boundingBox ?? new THREE.Box3();
      const half = new THREE.Vector3(((box.max.x - box.min.x) / 2) * node.scale.x, 0, 0);
      half.applyQuaternion(node.quaternion);
      this.lines.push({ node, at: node.position.clone(), scaleX: node.scale.x, half });
    }
    this.seal = this.root.getObjectByName('Letter_Seal');
  }

  /** `written` lines are on the paper, 0..LETTER_LINES; `sealed` shows the seal. */
  write(written: number, sealed: boolean): void {
    this.lines.forEach((line, i) => {
      const k = THREE.MathUtils.clamp(written - i, 0, 1);
      line.node.visible = k > 0;
      line.node.scale.x = line.scaleX * Math.max(k, 0.001);
      line.node.position.copy(line.at).addScaledVector(line.half, k - 1);
    });
    if (this.seal) this.seal.visible = sealed;
  }

  /** Where the pen is after `written` lines, in the world. */
  pen(written: number, out: THREE.Vector3): THREE.Vector3 {
    const i = Math.min(this.lines.length - 1, Math.floor(written));
    const line = this.lines[i];
    if (!line) return this.root.getWorldPosition(out);
    out.copy(line.at).addScaledVector(line.half, 2 * Math.min(1, written - i) - 1);
    return (line.node.parent ?? this.root).localToWorld(out);
  }
}

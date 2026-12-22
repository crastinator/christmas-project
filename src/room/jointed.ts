import * as THREE from 'three';
import { isMesh } from '../render/kit';

/**
 * A bend across a model: everything above `from`..`to` turns about the level `at` by `angle`
 * around x (forwards for a figure facing +z) and by `turn` around y.
 */
export interface Joint {
  from: number;
  to: number;
  at: number;
  angle: number;
  turn?: number;
}

/**
 * Bends the plain models of the kit, which have no skeleton: the joints move the vertices, the
 * topmost joint first. The kit's flat shading takes its normals from the bent faces.
 */
export class Jointed {
  private readonly meshes: { position: THREE.BufferAttribute; rest: Float32Array }[] = [];

  constructor(
    root: THREE.Object3D,
    /** From the top down. */
    readonly joints: readonly Joint[],
  ) {
    root.traverse((o) => {
      if (!isMesh(o)) return;
      const position = o.geometry.getAttribute('position') as THREE.BufferAttribute;
      this.meshes.push({ position, rest: Float32Array.from(position.array) });
      o.frustumCulled = false;
    });
  }

  /** Where a point of the unbent model is now. */
  bend(p: THREE.Vector3): THREE.Vector3 {
    // Weights go by the unbent height, so a joint does not depend on the ones above it.
    const height = p.y;
    for (const j of this.joints) {
      const k = THREE.MathUtils.smoothstep(height, j.from, j.to);
      if (k === 0) continue;
      p.y -= j.at;
      if (j.turn) p.applyAxisAngle(Y, j.turn * k);
      p.applyAxisAngle(X, j.angle * k);
      p.y += j.at;
    }
    return p;
  }

  update(): void {
    for (const { position, rest } of this.meshes) {
      for (let i = 0; i < position.count; i++) {
        this.bend(point.fromArray(rest, i * 3));
        position.setXYZ(i, point.x, point.y, point.z);
      }
      position.needsUpdate = true;
    }
  }
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const point = new THREE.Vector3();

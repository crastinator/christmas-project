import * as THREE from 'three';

type Resource = THREE.BufferGeometry | THREE.Material | THREE.Texture;

const shared = new WeakSet<Resource>();

/**
 * Keeps a resource that outlives a run (kit geometry, cached merges, module-level materials) out
 * of `disposeTree`. Freeing one would not break anything, but three would re-upload it and, once
 * no material uses a shader program, recompile that program on the next run's first frame.
 */
export function markShared<T extends Resource>(resource: T): T {
  shared.add(resource);
  return resource;
}

/** Frees the GPU side of a run's own geometries, materials and their textures under `root`. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    // Frees the instance matrix (and colour) buffers too.
    if (o instanceof THREE.InstancedMesh) o.dispose();
    const r = o as Partial<THREE.Mesh>;
    if (!r.geometry) return;
    if (!shared.has(r.geometry)) r.geometry.dispose();
    const mats = Array.isArray(r.material) ? r.material : r.material ? [r.material] : [];
    for (const m of mats) {
      if (shared.has(m)) continue;
      for (const value of Object.values(m)) {
        if (value instanceof THREE.Texture && !shared.has(value)) value.dispose();
      }
      m.dispose();
    }
  });
}

/**
 * `addToWorld` for a parent: adds the object; the returned undo removes it and frees what
 * `disposeTree` frees. The view and the rule leak test share it.
 */
export function mountInto(parent: THREE.Object3D): (obj: THREE.Object3D) => () => void {
  return (obj) => {
    parent.add(obj);
    return () => {
      obj.removeFromParent();
      disposeTree(obj);
    };
  };
}

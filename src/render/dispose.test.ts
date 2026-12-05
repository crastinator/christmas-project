import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { disposeTree, markShared } from './dispose';

function spyDispose(r: THREE.BufferGeometry | THREE.Material | THREE.Texture): () => void {
  const spy = vi.fn();
  (r as THREE.EventDispatcher<{ dispose: object }>).addEventListener('dispose', spy);
  return spy;
}

describe('disposeTree', () => {
  it('frees a run’s own resources but keeps shared ones', () => {
    const ownGeo = new THREE.BoxGeometry();
    const sharedGeo = markShared(new THREE.BoxGeometry());
    const ownTex = new THREE.Texture();
    const sharedTex = markShared(new THREE.Texture());
    const ownMat = new THREE.MeshBasicMaterial({ map: ownTex });
    const withSharedMap = new THREE.MeshBasicMaterial({ map: sharedTex });
    const sharedMat = markShared(new THREE.MeshBasicMaterial());
    const root = new THREE.Group();
    root.add(new THREE.Mesh(ownGeo, ownMat));
    root.add(new THREE.Mesh(sharedGeo, [withSharedMap, sharedMat]));

    const spies = {
      ownGeo: spyDispose(ownGeo),
      sharedGeo: spyDispose(sharedGeo),
      ownTex: spyDispose(ownTex),
      sharedTex: spyDispose(sharedTex),
      ownMat: spyDispose(ownMat),
      withSharedMap: spyDispose(withSharedMap),
      sharedMat: spyDispose(sharedMat),
    };
    disposeTree(root);

    expect(spies.ownGeo).toHaveBeenCalledOnce();
    expect(spies.ownTex).toHaveBeenCalledOnce();
    expect(spies.ownMat).toHaveBeenCalledOnce();
    expect(spies.withSharedMap).toHaveBeenCalledOnce();
    expect(spies.sharedGeo).not.toHaveBeenCalled();
    expect(spies.sharedTex).not.toHaveBeenCalled();
    expect(spies.sharedMat).not.toHaveBeenCalled();
  });
});

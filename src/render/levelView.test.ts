import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createFlatWorld } from '../world/flatWorld';
import type { Kit } from './kit';
import { buildFirs, treeMatrix } from './levelView';

it('hides and shows a single tree of the instanced forest', () => {
  const world = createFlatWorld(1);
  world.trees = [0, 1, 0].map((variant, i) => ({
    x: i * 2,
    z: 1,
    rotY: i,
    scale: 1,
    variant: variant as 0 | 1,
  }));
  const kit = {
    vertexColorMaterial: new THREE.MeshStandardMaterial(),
    instanced: () => ({ body: new THREE.BoxGeometry(), glow: null, glowColor: new THREE.Color() }),
  } as unknown as Kit;
  const root = new THREE.Group();
  const showTree = buildFirs(world, kit, root);
  const fir = root.getObjectByName('Fir_A')?.children[0] as THREE.InstancedMesh;
  const at = (i: number): THREE.Matrix4 => {
    const m = new THREE.Matrix4();
    fir.getMatrixAt(i, m);
    return m;
  };
  const placed = [at(0), at(1)];
  const last = world.trees[2];
  if (!last) throw new Error('no tree');
  treeMatrix(world, last)
    .toArray()
    .forEach((v, i) => {
      expect(placed[1]?.elements[i]).toBeCloseTo(v, 5);
    });

  showTree(2, false);
  expect(at(1).getMaxScaleOnAxis()).toBe(0);
  expect(at(0)).toEqual(placed[0]);
  showTree(2, true);
  expect(at(1)).toEqual(placed[1]);
  expect(() => {
    showTree(99, false);
  }).not.toThrow();
});

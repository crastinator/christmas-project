import * as THREE from 'three';
import { expect, it } from 'vitest';
import { IceChips } from './chips';

it('splinters thrown in the air fall all the way to the snow under them', () => {
  const snow = (x: number) => 0.4 * x;
  const chips = new IceChips(new THREE.BufferGeometry(), new THREE.Material(), snow);
  chips.burst({ x: 1, y: 1.1, z: 0, height: 0.1, radius: 0.05, count: 12, start: 0 });
  chips.begin(0.9);
  expect(chips.mesh.count).toBe(12);
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  for (let i = 0; i < chips.mesh.count; i++) {
    chips.mesh.getMatrixAt(i, m);
    at.setFromMatrixPosition(m);
    expect(at.y).toBeCloseTo(snow(at.x) + 0.03);
  }
});

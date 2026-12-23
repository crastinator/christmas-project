import * as THREE from 'three';
import { expect, it } from 'vitest';
import { IceChips } from './chips';

it.each([
  ['a needle that shattered in the air', { y: 1.1, height: 0.1, radius: 0.05 }],
  ['the ice of a whole tall spruce', { y: 0.4, height: 3, radius: 0.9 }],
])('splinters of %s fall all the way to the snow before they are gone', (_name, from) => {
  const snow = (x: number) => 0.2 * x;
  const chips = new IceChips(new THREE.BufferGeometry(), new THREE.Material(), snow);
  chips.burst({ x: 1, z: 0, count: 34, start: 0, ...from });
  let last: THREE.Vector3[] = [];
  for (let now = 0; ; now += 1 / 60) {
    chips.begin(now);
    if (chips.mesh.count === 0) break;
    last = Array.from({ length: chips.mesh.count }, (_, i) => {
      const m = new THREE.Matrix4();
      chips.mesh.getMatrixAt(i, m);
      return new THREE.Vector3().setFromMatrixPosition(m);
    });
  }
  expect(last).toHaveLength(34);
  for (const at of last) expect(at.y).toBeCloseTo(snow(at.x) + 0.03);
});

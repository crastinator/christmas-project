import * as THREE from 'three';
import { expect, it } from 'vitest';
import { IcedFirs } from './iceMaterial';

it('ice that is still growing is drawn but casts no shadow', () => {
  const firs = new IcedFirs(new THREE.ConeGeometry(), new THREE.Material(), 3, true);
  const at = (x: number) => new THREE.Matrix4().makeTranslation(x, 0, 0);
  firs.begin();
  firs.add(at(1), 0.3);
  firs.add(at(2), 1);
  firs.add(at(3), 1);
  firs.end();
  const { mesh } = firs;
  const drawn = () =>
    Array.from({ length: mesh.count }, (_, i) => {
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(i, m);
      return new THREE.Vector3().setFromMatrixPosition(m).x;
    });
  const all = drawn();
  expect([...all].sort()).toEqual([1, 2, 3]);
  // Each tree keeps its own ice front when they change places.
  expect(mesh.geometry.getAttribute('aIce').getX(all.indexOf(1))).toBeLessThan(
    mesh.geometry.getAttribute('aIce').getX(all.indexOf(2)),
  );
  const shadowPass = [null, null, null, null, null, null, null] as unknown as Parameters<
    typeof mesh.onBeforeShadow
  >;
  mesh.onBeforeShadow(...shadowPass);
  expect(drawn().sort()).toEqual([2, 3]);
  mesh.onAfterShadow(...shadowPass);
  expect(drawn()).toEqual(all);
});

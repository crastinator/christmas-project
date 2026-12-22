import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, expect, it } from 'vitest';
import { Kit } from '../render/kit';
import { GrinchFigure } from './grinchFigure';

let kit: Kit;

beforeAll(async () => {
  const file = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  kit = new Kit(await loader.parseAsync(new Uint8Array(file).buffer, ''));
});

function forearms(grinch: GrinchFigure): THREE.Object3D[] {
  const found: THREE.Object3D[] = [];
  grinch.root.traverse((o) => {
    if (o.name === 'Grinch_Forearm') found.push(o);
  });
  return found;
}

it('has a left and a right hand: at rest one is the mirror image of the other', () => {
  const grinch = new GrinchFigure(kit);
  const at = new THREE.Vector3(0.36, 0.52, 0.12);
  grinch.pose(0, 0, 0);
  grinch.rest('left', at);
  grinch.rest('right', at);
  grinch.root.updateMatrixWorld(true);
  const [left, right] = forearms(grinch).map((o) => new THREE.Box3().setFromObject(o, true));
  if (!left || !right) throw new Error('no forearms');
  expect(right.min.x).toBeCloseTo(-left.max.x, 3);
  expect(right.max.x).toBeCloseTo(-left.min.x, 3);
  for (const axis of ['y', 'z'] as const) {
    expect(right.min[axis]).toBeCloseTo(left.min[axis], 3);
    expect(right.max[axis]).toBeCloseTo(left.max[axis], 3);
  }
});

it('raises a hand from rest and lowers it without a jump of the elbow', () => {
  const grinch = new GrinchFigure(kit);
  const at = new THREE.Vector3(0.36, 0.52, 0.12);
  const brow = new THREE.Vector3(-0.03, 1.6, 0.5);
  const pole = new THREE.Vector3(0.9, -0.3, 0.2);
  const palm = new THREE.Vector3(0, 0, -1);
  grinch.pose(0.06, 0, 0);
  grinch.rest('right', at);
  const right = forearms(grinch)[1];
  if (!right) throw new Error('no forearm');
  const before = right.position.clone();
  const turned = right.quaternion.clone();
  for (let k = 0; k <= 1; k += 0.01) {
    grinch.raise('right', at, brow, k, pole, palm);
    expect(right.position.distanceTo(before), `at ${k.toFixed(2)}`).toBeLessThan(0.04);
    expect(right.quaternion.angleTo(turned), `at ${k.toFixed(2)}`).toBeLessThan(0.25);
    before.copy(right.position);
    turned.copy(right.quaternion);
  }
});

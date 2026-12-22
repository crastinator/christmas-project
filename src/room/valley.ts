import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { Kit } from '../render/kit';
import { placed, village } from './pastScene';

/**
 * What the Ice Mountain looks out on (the child at the origin looks along -z): the Guiding Star and
 * the valley with the village under it. The same fifty years ago and tonight.
 */
export const STAR = new THREE.Vector3(16, 10.5, -50);
const VALLEY_Y = -8.5;
export const VILLAGE = new THREE.Vector3(12.5, VALLEY_Y, -43);
/** The snow no starlight falls on. */
const VALLEY_DARK = 0x59606e;

/** The valley floor, the hills behind it and the village among its firs. */
export function addValley(kit: Kit, land: THREE.Group, rng: Rng): void {
  const valley = new THREE.Mesh(
    new THREE.PlaneGeometry(170, 70, 30, 14),
    new THREE.MeshStandardMaterial({ color: VALLEY_DARK, flatShading: true, roughness: 0.9 }),
  );
  const pos = valley.geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setZ(i, rng.range(-0.35, 0.15));
  valley.rotation.x = -Math.PI / 2;
  valley.position.set(0, VALLEY_Y, -36);
  land.add(valley);
  for (const [x, z, r, h] of [
    [-20, -54, 17, 9],
    [34, -56, 18, 8],
    [2, -60, 15, 6],
  ] as const) {
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 8),
      new THREE.MeshStandardMaterial({ color: VALLEY_DARK, flatShading: true }),
    );
    hill.position.set(x, VALLEY_Y + h / 2 - 0.6, z);
    land.add(hill);
  }
  land.add(village(kit, VILLAGE.x, VALLEY_Y - 0.1, VILLAGE.z));
  for (let i = 0; i < 26; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(9, 19);
    land.add(
      placed(
        kit,
        rng.next() < 0.5 ? 'Fir_A' : 'Fir_B',
        VILLAGE.x + Math.cos(a) * r,
        VALLEY_Y - 0.2,
        VILLAGE.z + Math.sin(a) * r * 0.6,
        rng.range(0.8, 1.4),
      ),
    );
  }
}

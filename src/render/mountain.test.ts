import * as THREE from 'three';
import { expect, it } from 'vitest';
import { generateCave } from '../world/cave';
import { buildMountain, MOUTH_HEIGHT } from './mountain';

// One cave facing each compass direction.
it.each([1, 3, 5, 12345])('seals the cave mouth behind the elf (seed %i)', (seed) => {
  const world = generateCave({ seed });
  const s = world.cave;
  if (!s) throw new Error('No cave');
  const { mouth } = buildMountain(world, s);
  mouth.updateMatrixWorld();
  const inward = new THREE.Vector3(s.inX, 0, s.inZ);
  const across = new THREE.Vector3(s.inZ, 0, -s.inX);
  const sill = new THREE.Vector3(s.mouth.x, s.floor, s.mouth.z).addScaledVector(inward, 0.5);

  for (const side of [-0.25, 0, 0.25]) {
    const dir = inward.clone().addScaledVector(across, side).setY(-0.55).normalize();
    // Look down from the ledge through points 1 cm inside the opening.
    const depth = (x: number, y: number): number => {
      const origin = sill.clone().addScaledVector(across, x).sub(dir);
      origin.y += y;
      const ray = new THREE.Raycaster(origin, dir, 0, 3);
      const [hit] = ray.intersectObject(mouth);
      if (!hit) throw new Error(`Gap at (${x}, ${y}), view from side ${side}`);
      return hit.point.sub(sill).dot(inward);
    };
    expect(depth(0, 0.01)).toBeGreaterThan(0);
    expect(depth(-0.49, 1)).toBeGreaterThan(0);
    expect(depth(0.49, 1)).toBeGreaterThan(0);
    expect(depth(0, MOUTH_HEIGHT - 0.01)).toBeGreaterThan(0);
    expect(depth(0, 1)).toBeGreaterThan(0.5);
  }
});

import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { Kit } from '../render/kit';
import { SantaFigure } from './santaFigure';

/** The kit's arm points up from the shoulder; its palm is 0.62 above it. */
const PALM = 0.62;

it('brings the palm of either hand to the place it is told to, bowed or not', () => {
  const palms: THREE.Mesh[] = [];
  const kit = {
    compact: (name: string) => {
      const g = new THREE.BufferGeometry();
      const tip = new THREE.Vector3(0, PALM, 0);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tip.toArray()), 3));
      const mesh = new THREE.Mesh(g);
      if (name === 'Santa_Arm') palms.push(mesh);
      return new THREE.Group().add(mesh);
    },
  } as unknown as Kit;
  const santa = new SantaFigure(kit);
  santa.root.position.set(2, 0, -0.2);
  santa.root.rotation.y = Math.PI;
  const target = new THREE.Vector3(1.8, 1.1, -0.65);
  for (const lean of [0, 0.4]) {
    santa.pose(lean, 0.3, 0.1);
    for (const [i, side] of (['left', 'right'] as const).entries()) {
      santa.reach(side, target, 1);
      santa.root.updateMatrixWorld(true);
      const palm = palms[i];
      if (!palm) throw new Error('no arm');
      const at = palm.localToWorld(
        new THREE.Vector3().fromBufferAttribute(palm.geometry.getAttribute('position'), 0),
      );
      expect(at.distanceTo(target)).toBeLessThan(0.03);
    }
  }
});

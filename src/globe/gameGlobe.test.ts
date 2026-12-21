import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { Kit } from '../render/kit';
import { GameGlobe } from './gameGlobe';

function makeGlobe(): GameGlobe {
  const scene = new THREE.Group();
  for (const name of ['Pedestal', 'Grinch_Hand']) {
    const asset = new THREE.Group();
    asset.name = name;
    scene.add(asset);
  }
  return new GameGlobe(new Kit({ scene } as GLTF), 12, 'globe.forest', 0, new THREE.Texture());
}

it('keeps both thumbs on the camera side of the glass as the camera turns', () => {
  const globe = makeGlobe();
  const hands = globe.tilt.children.filter((node) => node.name === 'Grinch_Hand');
  expect(hands).toHaveLength(2);
  for (const angle of [0, Math.PI / 2, Math.PI]) {
    globe.update(1, 0, 0, 1, 1, angle);
    const towardCamera = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    for (const hand of hands) {
      // The thumb grows out of the model's positive X side.
      const thumb = hand.localToWorld(new THREE.Vector3(1, 0, 0)).sub(hand.position);
      expect(thumb.dot(towardCamera)).toBeGreaterThan(0);
    }
  }
});

it('draws the inner glass only in the wide shot of an active shake', () => {
  const globe = makeGlobe();
  const inner = globe.tilt.getObjectByProperty('renderOrder', 8) as THREE.Mesh<
    THREE.SphereGeometry,
    THREE.ShaderMaterial
  >;

  globe.setGlare(1, 0, 0.25);
  expect(inner.visible).toBe(false);
  globe.setGlare(0.9, 1, 0.125);
  expect(inner.visible).toBe(false);
  globe.setGlare(0.9, 1, 0.125);
  expect(inner.visible).toBe(true);
  expect(inner.material.uniforms.uFade?.value).toBeCloseTo(0.5);
  globe.setGlare(0.9, 1, 0.125);
  expect(inner.material.uniforms.uFade?.value).toBe(1);
  globe.setGlare(0.3, 1, 0);
  expect(inner.visible).toBe(false);
  globe.setGlare(0.9, 0.2, 0);
  expect(inner.material.uniforms.uFade?.value).toBeCloseTo(0.5);
  globe.setGlare(0.9, 0.05, 0);
  expect(inner.visible).toBe(false);
  globe.setGlare(1, 0, 0.25);
  globe.setGlare(1, 1, 0.125);
  expect(inner.visible).toBe(false);
});

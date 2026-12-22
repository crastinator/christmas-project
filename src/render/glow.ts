import * as THREE from 'three';
import { markShared } from './dispose';

let glowMap: THREE.DataTexture | null = null;

/** A smooth halo: bright core, long soft falloff (the snow's soft dot is too small and hard). */
function glowTexture(): THREE.DataTexture {
  if (glowMap) return glowMap;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = d >= 1 ? 0 : Math.exp(-d * d * 7) * 0.85 + Math.exp(-d * 18) * 0.6 * (1 - d);
      data.set([255, 255, 255, Math.round(Math.min(1, a) * 255)], (y * size + x) * 4);
    }
  }
  glowMap = markShared(new THREE.DataTexture(data, size, size));
  glowMap.magFilter = THREE.LinearFilter;
  glowMap.minFilter = THREE.LinearFilter;
  glowMap.needsUpdate = true;
  return glowMap;
}

/** An additive halo that always faces the camera, `size` metres across. */
export function glowSprite(color: number, size: number, opacity: number): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  // Every sprite shares one quad: freeing it with the stage would only force a re-upload.
  markShared(sprite.geometry);
  sprite.scale.setScalar(size);
  return sprite;
}

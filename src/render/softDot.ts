import * as THREE from 'three';
import { markShared } from './dispose';

let cached: THREE.DataTexture | null = null;

/** A soft round dot for `PointsMaterial.map`, so snowflakes are not squares. */
export function softDotTexture(): THREE.DataTexture {
  if (cached) return cached;
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = Math.max(0, Math.min(1, (1 - d) * 2.2));
      data.set([255, 255, 255, Math.round(a * 255)], (y * size + x) * 4);
    }
  }
  cached = markShared(new THREE.DataTexture(data, size, size));
  cached.needsUpdate = true;
  return cached;
}

let glow: THREE.DataTexture | null = null;

/** A smooth round falloff for pools of light and haloes, drawn metres wide without steps. */
export function glowTexture(): THREE.DataTexture {
  if (glow) return glow;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const k = Math.max(0, Math.min(1, (1 - d) * 1.5));
      data.set([255, 255, 255, Math.round(k * k * (3 - 2 * k) * 255)], (y * size + x) * 4);
    }
  }
  glow = markShared(new THREE.DataTexture(data, size, size));
  glow.minFilter = glow.magFilter = THREE.LinearFilter;
  glow.needsUpdate = true;
  return glow;
}

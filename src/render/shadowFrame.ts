import * as THREE from 'three';

/** Half-size of the shadow box when the whole globe is in view (the old fixed 32×32 m box). */
export const SHADOW_MAX_HALF = 16;
/** Casters just outside the view still throw shadows into it. */
const MARGIN = 2;
/** Box size steps: a box that resizes every frame would make shadow edges crawl. */
const HALF_STEP = 0.5;

/**
 * Half-size of a shadow box that covers the ground an orthographic iso camera sees: the screen
 * height stretches over `height / sin(elevation)` of ground, and the box must hold that rectangle
 * at any azimuth, so it takes the half-diagonal.
 */
export function shadowHalfSize(viewWidth: number, viewHeight: number, elevation: number): number {
  const depth = viewHeight / Math.sin(elevation);
  const half = Math.hypot(viewWidth, depth) / 2 + MARGIN;
  return Math.min(SHADOW_MAX_HALF, Math.ceil(half / HALF_STEP) * HALF_STEP);
}

/**
 * Moves `center` to the nearest whole shadow texel across the light's view, so the shadow map
 * samples the same world points while the box follows the camera (no shimmering edges).
 */
export function snapToTexel(
  center: THREE.Vector3,
  lightDir: THREE.Vector3,
  texel: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const right = scratchRight.crossVectors(UP, lightDir);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  right.normalize();
  const up = scratchUp.crossVectors(lightDir, right).normalize();
  const along = center.dot(lightDir);
  const x = Math.round(center.dot(right) / texel) * texel;
  const y = Math.round(center.dot(up) / texel) * texel;
  return out.copy(lightDir).multiplyScalar(along).addScaledVector(right, x).addScaledVector(up, y);
}

const UP = new THREE.Vector3(0, 1, 0);
const scratchRight = new THREE.Vector3();
const scratchUp = new THREE.Vector3();

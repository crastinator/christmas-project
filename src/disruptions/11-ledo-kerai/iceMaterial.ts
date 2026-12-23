import * as THREE from 'three';
import { PALETTE } from '../../render/palette';

/** Per instance: the height the ice has reached, in the model's units. */
const ATTRIBUTE = 'aIce';

/** vHem: each tier is a cone, so it runs from 0 at its point to 1 along its lower edge. */
const VERTEX_HEAD = `
attribute float ${ATTRIBUTE};
varying float vIce;
varying vec3 vIceAt;
varying float vHem;`;

/** The front climbs as a jagged line round the tree, not a flat cut. */
const FRAGMENT_HEAD = `
varying float vIce;
varying vec3 vIceAt;
varying float vHem;
bool iceCut = false;
float iceFront() {
  float a = atan(vIceAt.z, vIceAt.x + 1e-4);
  return vIce + 0.14 * sin(a * 7.0 + vIceAt.y * 2.0) + 0.06 * sin(a * 17.0);
}`;

/** Ice up to the front, with a bright rim where it is growing. */
const ICE = `
  float front = iceFront();
  iceCut = vIceAt.y > front;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 1.0 - smoothstep(0.0, 0.35, front - vIceAt.y));`;

/** The green tree above the front; its branch tips are frosted: this spruce is enchanted. */
const FROSTED = `
  iceCut = vIceAt.y < iceFront() - 0.4;
  float rime = smoothstep(0.66, 0.84, vHem + 0.07 * sin(atan(vIceAt.z, vIceAt.x + 1e-4) * 21.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.88, 1.0), rime * 0.8);`;

/**
 * Cut fragments go at the very end: flat shading takes derivatives of the position, which are
 * undefined after a discard, and one NaN pixel turns the whole frame black through the bloom.
 */
const CUT = '#include <dithering_fragment>\n  if (iceCut) discard;';

function patched(base: THREE.MeshStandardMaterial, key: string, body: string) {
  base.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_HEAD}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n  vIce = ${ATTRIBUTE};\n  vIceAt = position;\n  vHem = step(0.2, length(position.xz));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${body}`)
      .replace('#include <dithering_fragment>', CUT);
  };
  base.customProgramCacheKey = () => `ice-spell:${key}`;
  return base;
}

export function iceMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.2,
    emissive: PALETTE.iceSpellDeep,
    emissiveIntensity: 0.12,
  });
}

export const growingIceMaterial = (): THREE.MeshStandardMaterial =>
  patched(iceMaterial(), 'ice', ICE);

export const frostedFirMaterial = (): THREE.MeshStandardMaterial =>
  patched(
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }),
    'frosted',
    FROSTED,
  );

/** One model of the forest, instanced, each tree with its own ice front. */
export class IcedFirs {
  readonly mesh: THREE.InstancedMesh;
  private readonly ice: THREE.InstancedBufferAttribute;
  private readonly height: number;
  /** Trees of ice to the very top; they come first in the mesh. */
  private whole = 0;
  private readonly moved = new THREE.Matrix4();

  /** `growing`: the mesh is the ice itself. Until it is whole, the part not there yet casts no shadow. */
  constructor(
    body: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
    growing = false,
  ) {
    // The kit's geometry is shared: the attribute goes on a copy.
    const geometry = body.clone();
    geometry.computeBoundingBox();
    this.height = geometry.boundingBox?.max.y ?? 1;
    this.ice = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    geometry.setAttribute(ATTRIBUTE, this.ice);
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    if (!growing) return;
    let drawn = 0;
    this.mesh.onBeforeShadow = () => {
      drawn = this.mesh.count;
      this.mesh.count = this.whole;
    };
    this.mesh.onAfterShadow = () => {
      this.mesh.count = drawn;
    };
  }

  begin(): void {
    this.mesh.count = 0;
    this.whole = 0;
  }

  /** `grown`: 0 = no ice yet, 1 = ice to the very top. */
  add(matrix: THREE.Matrix4, grown: number): void {
    let i = this.mesh.count++;
    if (grown >= 1) {
      this.mesh.getMatrixAt(this.whole, this.moved);
      this.mesh.setMatrixAt(i, this.moved);
      this.ice.setX(i, this.ice.getX(this.whole));
      i = this.whole++;
    }
    this.mesh.setMatrixAt(i, matrix);
    this.ice.setX(i, -0.25 + grown * (this.height + 0.9));
  }

  end(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.ice.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

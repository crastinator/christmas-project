import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { glowSprite } from '../render/glow';
import { PALETTE } from '../render/palette';

/**
 * What fifty years ago looks like in the memories (docs/ISTORIJA.md "Kat-scenos"): a yellowed old
 * photograph under a brown night, and the Guiding Star still whole.
 */

/** Background and fog of the past. */
export const NIGHT = 0x2c2115;
/** What an old photograph does to every colour but the child's. */
const SEPIA = new THREE.Color(1.0, 0.8, 0.54);
const YELLOWED = 0.82;

const SKY_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform vec3 top;
  uniform vec3 horizon;
  void main() {
    gl_FragColor = vec4(mix(horizon, top, smoothstep(0.32, 0.8, vUv.y)), 1.0);
  }
`;
const UV_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
/** The star's light in the air: soft at its sides, strongest at the star. */
const BEAM_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vDown;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vDown = 1.0 - uv.y;
    gl_Position = projectionMatrix * mv;
  }
`;
const BEAM_FRAG = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vDown;
  void main() {
    float side = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
    float a = side * mix(0.34, 0.1, vDown) * smoothstep(0.0, 0.06, vDown);
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * a, a);
  }
`;
const POOL_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float uGround;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = 0.42 * (1.0 - smoothstep(0.7, 1.0, d)) * uGround;
    gl_FragColor = vec4(vec3(1.0, 0.83, 0.52) * a, a);
  }
`;

const UP = new THREE.Vector3(0, 1, 0);

function skyMaterial(top: number[], horizon: number[]): THREE.ShaderMaterial {
  const uniforms = {
    top: { value: new THREE.Vector3().fromArray(top) },
    horizon: { value: new THREE.Vector3().fromArray(horizon) },
  };
  return new THREE.ShaderMaterial({
    vertexShader: UV_VERT,
    fragmentShader: SKY_FRAG,
    uniforms,
    depthWrite: false,
  });
}

/** Tonight's blue sky, all round: the finale's cameras look every way. */
export function nightSky(): THREE.Mesh {
  const material = skyMaterial([0.01, 0.016, 0.05], [0.075, 0.1, 0.21]);
  material.side = THREE.BackSide;
  return new THREE.Mesh(new THREE.SphereGeometry(118, 24, 16), material);
}

/** The brown night far behind everything. */
export function pastSky(): THREE.Mesh {
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 84),
    skyMaterial([0.028, 0.019, 0.011], [0.21, 0.14, 0.072]),
  );
  sky.position.set(0, 4, -66);
  return sky;
}

/** Small steady stars in front of `pastSky`. */
export function pastStars(rng: Rng): THREE.Points {
  const count = 220;
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) at.set([rng.range(-45, 45), rng.range(0, 34), -64], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color: 0xe8d2a4,
      size: 1.4,
      sizeAttenuation: false,
      fog: false,
      transparent: true,
      opacity: 0.7,
    }),
  );
}

export interface GuidingStar {
  root: THREE.Group;
  shimmer(t: number): void;
  /** Turns the beam elsewhere; `ground` 0..1 dims the patch it lights where it falls on nothing flat. */
  aim(at: THREE.Vector3, radius: number, ground?: number): void;
}

/** The Guiding Star whole at `place`, its beam, and the patch of ground round `at` it reaches. */
export function guidingStar(
  place: THREE.Vector3,
  at: THREE.Vector3,
  radius: number,
  /** The light it throws on what stands there. */
  light = 520,
): GuidingStar {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? 1.15 : 0.45;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const core = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({
      color: 0xfff6dc,
      fog: false,
      transparent: true,
      depthWrite: false,
    }),
  );
  const glow = glowSprite(PALETTE.shard, 9, 0.95);
  glow.material.fog = false;
  const star = new THREE.Group();
  star.add(glow, core);
  star.position.copy(place);

  const uniforms = { uGround: { value: 1 } };
  const lit = (vertexShader: string, fragmentShader: string): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  const length = place.distanceTo(at);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, radius * 0.86, length, 40, 1, true),
    lit(BEAM_VERT, BEAM_FRAG),
  );
  const pool = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), lit(UV_VERT, POOL_FRAG));
  pool.rotation.x = -Math.PI / 2;
  const warm = new THREE.PointLight(0xffd58c, light, 22, 1.6);
  const down = new THREE.Vector3();
  const aim: GuidingStar['aim'] = (to, wide, ground = 1) => {
    down.copy(to).sub(place);
    beam.position.copy(place).addScaledVector(down, 0.5);
    beam.scale.set(wide / radius, down.length() / length, wide / radius);
    beam.quaternion.setFromUnitVectors(UP, down.negate().normalize());
    pool.position.set(to.x, to.y + 0.4, to.z);
    pool.scale.setScalar(wide / radius);
    warm.position.set(to.x, to.y + 10, to.z + 4);
    warm.intensity = light * ground;
    uniforms.uGround.value = ground;
  };
  aim(at, radius);
  const root = new THREE.Group();
  root.add(star, beam, pool, warm);
  return {
    root,
    aim,
    shimmer(t) {
      glow.scale.setScalar(9 * (1 + Math.sin(t * 1.9) * 0.05));
      star.rotation.z = Math.sin(t * 0.4) * 0.03;
    },
  };
}

/** Wraps `x` into 0..size, for flakes that come round again. */
export function wrap(x: number, size: number): number {
  return ((x % size) + size) % size;
}

/** Fades a mesh's colours to those of an old photograph; the light and dark stay. */
export function yellow(mesh: THREE.Mesh): void {
  const toned = (c: THREE.Color): THREE.Color => {
    const light = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
    return c.lerp(SEPIA.clone().multiplyScalar(light), YELLOWED);
  };
  const mat = mesh.material as THREE.MeshStandardMaterial;
  const colors = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!mat.vertexColors || !colors) {
    toned(mat.color);
    return;
  }
  const c = new THREE.Color();
  for (let i = 0; i < colors.count; i++) {
    toned(c.fromBufferAttribute(colors, i));
    colors.setXYZ(i, c.r, c.g, c.b);
  }
}

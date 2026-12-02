import * as THREE from 'three';
import { createRng } from '../core/rng';
import { PALETTE } from '../render/palette';
import { softDotTexture } from '../render/softDot';
import type { GlobeTheme } from './defs';

const GLASS_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const GLASS_FRAG = /* glsl */ `
  uniform vec3 uTint;
  uniform float uGlow;
  uniform float uDim;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float f = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.5);
    // soft window highlight, upper left
    float spec = pow(max(dot(normalize(vNormal), normalize(vec3(-0.45, 0.6, 0.65))), 0.0), 40.0);
    vec3 col = mix(uTint, vec3(1.0), f * 0.6) + spec * 0.9 + uGlow * vec3(1.0, 0.85, 0.5) * f;
    float a = 0.05 + f * 0.55 + spec * 0.6 + uDim * 0.45;
    gl_FragColor = vec4(mix(col, uTint * 0.25, uDim), clamp(a, 0.0, 0.95));
  }
`;

interface Flake {
  x: number;
  y: number;
  z: number;
  speed: number;
}

/**
 * A snow globe as a toy on the sill: pedestal, Fresnel glass, a tiny diorama and falling snow.
 * Presentation only. The in-game globe still lives in GameView; it moves here on 12-06 (PLAN §3.13).
 */
export class GlobeView {
  readonly root = new THREE.Group();
  /** The glass sphere; raycast against it for hover and clicks. */
  readonly glass: THREE.Mesh;
  readonly radius: number;
  private readonly lift = new THREE.Group();
  private readonly glassMat: THREE.ShaderMaterial;
  private readonly snow: THREE.Points;
  private readonly flakes: Flake[] = [];
  private highlight = 0;
  private highlightGoal = 0;
  private pulse = false;
  private time = 0;

  constructor(theme: GlobeTheme, radius: number, opts: { dark?: boolean } = {}) {
    this.radius = radius;
    const r = radius;
    const baseH = r * 0.5;
    this.root.add(this.lift);

    const base = flat(new THREE.CylinderGeometry(r * 0.9, r * 1.05, baseH, 10), PALETTE.wood);
    base.position.y = baseH / 2;
    const ring = flat(new THREE.TorusGeometry(r * 0.9, r * 0.06, 6, 24), PALETTE.gold, {
      metalness: 0.7,
      roughness: 0.35,
    });
    ring.rotation.x = Math.PI / 2;
    ring.position.y = baseH;
    const plate = flat(new THREE.BoxGeometry(r * 0.7, r * 0.2, r * 0.04), PALETTE.gold, {
      metalness: 0.7,
      roughness: 0.35,
    });
    plate.position.set(0, baseH * 0.5, r * 0.98);
    plate.rotation.x = -0.12;
    this.lift.add(base, ring, plate);

    const inner = new THREE.Group();
    inner.position.y = baseH + r * 0.05;
    this.lift.add(inner);
    const groundColor = theme === 'cave' ? 0x8a8f99 : PALETTE.snow;
    const ground = flat(new THREE.CylinderGeometry(r * 0.88, r * 0.88, r * 0.12, 14), groundColor);
    ground.position.y = r * 0.02;
    inner.add(ground);
    buildDiorama(inner, theme, r);

    this.glassMat = new THREE.ShaderMaterial({
      vertexShader: GLASS_VERT,
      fragmentShader: GLASS_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTint: { value: new THREE.Color(theme === 'cave' ? 0x9fc28a : 0xdbe8f7) },
        uGlow: { value: 0 },
        uDim: { value: opts.dark ? 0.55 : 0 },
      },
    });
    this.glass = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), this.glassMat);
    this.glass.position.y = baseH + r * 0.78;
    this.glass.renderOrder = 2;
    this.lift.add(this.glass);

    const rng = createRng(0x910be).fork(theme);
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const f = randomInSphere(rng.next(), rng.next(), rng.next(), r * 0.85);
      f.speed = rng.range(0.02, 0.05);
      this.flakes.push(f);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.snow = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: PALETTE.snow,
        size: r * 0.07,
        map: softDotTexture(),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    this.snow.position.copy(this.glass.position);
    this.snow.renderOrder = 1;
    this.lift.add(this.snow);
    this.writeFlakes();
  }

  /** World-space centre of the glass sphere. */
  center(out = new THREE.Vector3()): THREE.Vector3 {
    return this.glass.getWorldPosition(out);
  }

  setHighlighted(on: boolean): void {
    this.highlightGoal = on ? 1 : 0;
  }

  /** A slow glow that says "click me" (the next playable globe). */
  setPulse(on: boolean): void {
    this.pulse = on;
  }

  update(dt: number): void {
    this.time += dt;
    this.highlight += (this.highlightGoal - this.highlight) * (1 - Math.exp(-10 * dt));
    this.lift.position.y = this.highlight * this.radius * 0.18;
    const glow = this.glassMat.uniforms['uGlow'];
    const breath = this.pulse ? 0.45 + 0.35 * Math.sin(this.time * 2.4) : 0;
    if (glow) glow.value = Math.max(this.highlight, breath);
    const lim = this.radius * 0.85;
    for (const f of this.flakes) {
      f.y -= f.speed * dt;
      if (f.x * f.x + f.y * f.y + f.z * f.z > lim * lim || f.y < -lim * 0.35) f.y = lim * 0.8;
    }
    this.writeFlakes();
  }

  private writeFlakes(): void {
    const attr = this.snow.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.flakes.forEach((f, i) => attr.setXYZ(i, f.x, f.y, f.z));
    attr.needsUpdate = true;
  }
}

function randomInSphere(u: number, v: number, w: number, r: number): Flake {
  const theta = u * Math.PI * 2;
  const phi = Math.acos(2 * v - 1);
  const rr = r * Math.cbrt(w);
  return {
    x: rr * Math.sin(phi) * Math.cos(theta),
    y: rr * Math.cos(phi),
    z: rr * Math.sin(phi) * Math.sin(theta),
    speed: 0,
  };
}

function flat(
  geo: THREE.BufferGeometry,
  color: number,
  opts: { metalness?: number; roughness?: number; emissive?: number } = {},
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: opts.roughness ?? 0.85,
    metalness: opts.metalness ?? 0,
  });
  if (opts.emissive !== undefined) {
    mat.emissive.set(opts.emissive);
    mat.emissiveIntensity = 2;
  }
  return new THREE.Mesh(geo, mat);
}

function pine(r: number, h: number, color: number = PALETTE.pine): THREE.Group {
  const g = new THREE.Group();
  const a = flat(new THREE.ConeGeometry(r, h * 0.65, 6), color);
  a.position.y = h * 0.35;
  const b = flat(new THREE.ConeGeometry(r * 0.7, h * 0.5, 6), color);
  b.position.y = h * 0.7;
  g.add(a, b);
  return g;
}

function place(parent: THREE.Object3D, obj: THREE.Object3D, x: number, y: number, z: number) {
  obj.position.set(x, y, z);
  parent.add(obj);
}

function buildDiorama(inner: THREE.Group, theme: GlobeTheme, r: number): void {
  const y = r * 0.08;
  switch (theme) {
    case 'forest': {
      for (const [x, z, s] of [
        [-0.45, -0.3, 1],
        [0.4, -0.4, 0.85],
        [-0.15, -0.55, 1.15],
        [0.55, 0.15, 0.75],
        [-0.55, 0.2, 0.8],
      ] as const) {
        place(inner, pine(r * 0.16 * s, r * 0.6 * s), x * r, y, z * r);
      }
      const house = new THREE.Group();
      const walls = flat(new THREE.BoxGeometry(r * 0.28, r * 0.2, r * 0.24), PALETTE.wood);
      walls.position.y = r * 0.1;
      const roof = flat(new THREE.ConeGeometry(r * 0.24, r * 0.16, 4), PALETTE.berry);
      roof.position.y = r * 0.28;
      roof.rotation.y = Math.PI / 4;
      const win = flat(new THREE.BoxGeometry(r * 0.07, r * 0.07, 0.002), PALETTE.warm, {
        emissive: PALETTE.warm,
      });
      win.position.set(0, r * 0.1, r * 0.121);
      house.add(walls, roof, win);
      place(inner, house, r * 0.1, y, r * 0.15);
      break;
    }
    case 'lakes': {
      const ice = flat(new THREE.CylinderGeometry(r * 0.5, r * 0.5, r * 0.02, 10), 0xa9c8e8, {
        roughness: 0.2,
      });
      place(inner, ice, r * 0.05, y, r * 0.05);
      place(inner, pine(r * 0.14, r * 0.5), -r * 0.6, y, -r * 0.2);
      place(inner, pine(r * 0.12, r * 0.42), r * 0.6, y, -r * 0.35);
      place(inner, flat(new THREE.DodecahedronGeometry(r * 0.1, 0), 0x8f949c), r * 0.5, y, r * 0.4);
      break;
    }
    case 'bridges': {
      for (const s of [-1, 1]) {
        const rock = flat(new THREE.CylinderGeometry(r * 0.18, r * 0.26, r * 0.55, 6), 0x8f949c);
        place(inner, rock, s * r * 0.45, y + r * 0.27, 0);
        const cap = flat(new THREE.CylinderGeometry(r * 0.19, r * 0.19, r * 0.05, 6), PALETTE.snow);
        place(inner, cap, s * r * 0.45, y + r * 0.56, 0);
      }
      const bridge = flat(new THREE.BoxGeometry(r * 0.62, r * 0.03, r * 0.14), 0xbcd8ee, {
        roughness: 0.25,
      });
      bridge.rotation.z = 0.08;
      place(inner, bridge, 0, y + r * 0.55, 0);
      place(inner, pine(r * 0.1, r * 0.35), -r * 0.45, y + r * 0.58, 0);
      break;
    }
    case 'cave': {
      const hill = flat(new THREE.ConeGeometry(r * 0.6, r * 0.75, 7), 0x4d5058);
      place(inner, hill, 0, y + r * 0.37, -r * 0.1);
      const cap = flat(new THREE.ConeGeometry(r * 0.26, r * 0.25, 7), PALETTE.snow);
      place(inner, cap, 0, y + r * 0.63, -r * 0.1);
      const mouth = flat(new THREE.CircleGeometry(r * 0.12, 7), PALETTE.grinch, {
        emissive: PALETTE.grinch,
      });
      mouth.rotation.x = -0.25;
      place(inner, mouth, 0, y + r * 0.13, r * 0.33);
      break;
    }
  }
}

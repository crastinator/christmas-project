import * as THREE from 'three';
import { createRng } from '../core/rng';
import { isMesh, type Kit } from '../render/kit';
import { PALETTE } from '../render/palette';
import { softDotTexture } from '../render/softDot';
import type { GlobeTheme } from './defs';
import { createGlassDome, type GlassUniforms } from './glass';
import { paintNamePlate } from './namePlate';
import { stepFlakes, type Flake } from './snow';

/** Pedestal top in model units (art/blender/kit.py); the model is scaled by the glass radius. */
const PEDESTAL_TOP = 0.66;

/**
 * A snow globe as a toy on the sill: pedestal, Fresnel glass, a tiny diorama and falling snow.
 * Presentation only; the in-game globe is `GameGlobe`. Both share the glass and the pedestal.
 */
export class GlobeView {
  readonly root = new THREE.Group();
  /** The glass sphere; raycast against it for hover and clicks. */
  readonly glass: THREE.Mesh;
  readonly radius: number;
  private readonly lift = new THREE.Group();
  private readonly glassUniforms: GlassUniforms;
  private readonly snow: THREE.Points;
  private readonly flakes: Flake[] = [];
  private highlight = 0;
  private highlightGoal = 0;
  private pulse = false;
  private time = 0;
  private completed = false;
  /** A small shard by the pedestal, lit once the globe is done (docs/ISTORIJA.md K4). */
  private readonly shard: THREE.Object3D;

  constructor(
    theme: GlobeTheme,
    radius: number,
    kit: Kit,
    name: string,
    opts: { dark?: boolean } = {},
  ) {
    this.radius = radius;
    const r = radius;
    const baseH = PEDESTAL_TOP * r;
    this.root.add(this.lift);

    const pedestal = kit.clone('Pedestal');
    pedestal.scale.setScalar(r);
    const plate = pedestal.getObjectByName('Pedestal_Plate');
    if (plate && isMesh(plate)) paintNamePlate(plate, name);
    kit.bake(pedestal);
    this.lift.add(pedestal);

    this.shard = kit.clone('Shard');
    this.shard.scale.setScalar(r * 0.32);
    this.shard.position.set(r * 0.78, PEDESTAL_TOP * r * 0.35, r * 0.62);
    this.shard.visible = false;
    this.root.add(this.shard);

    const inner = new THREE.Group();
    inner.position.y = baseH;
    this.lift.add(inner);
    const groundColor = theme === 'cave' ? 0x8a8f99 : PALETTE.snow;
    const ground = flat(new THREE.CylinderGeometry(r * 0.84, r * 0.86, r * 0.06, 20), groundColor);
    ground.position.y = r * 0.03;
    inner.add(ground);
    buildDiorama(inner, theme, r, kit);
    // The menu shows four of these: one draw call per diorama instead of one per kit part.
    kit.bake(inner);

    const dome = createGlassDome(r, theme === 'cave' ? 0x9fc28a : 0xdbe8f7, 40);
    dome.group.position.y = baseH + r * 0.5;
    dome.uniforms.uDim.value = opts.dark ? 0.55 : 0;
    this.glassUniforms = dome.uniforms;
    this.glass = dome.outer;
    this.lift.add(dome.group);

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
    this.snow.position.set(0, baseH + r * 0.5, 0);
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

  /** The globe has been played through: a warm steady glow and its shard on the sill. */
  setCompleted(on: boolean): void {
    this.completed = on;
    this.shard.visible = on;
  }

  get isCompleted(): boolean {
    return this.completed;
  }

  update(dt: number): void {
    this.time += dt;
    this.highlight += (this.highlightGoal - this.highlight) * (1 - Math.exp(-10 * dt));
    this.lift.position.y = this.highlight * this.radius * 0.18;
    const breath = this.pulse ? 0.45 + 0.35 * Math.sin(this.time * 2.4) : 0;
    const done = this.completed ? 0.3 : 0;
    this.glassUniforms.uGlow.value = Math.max(this.highlight, breath, done);
    if (this.completed) this.shard.rotation.y += dt * 0.8;
    const lim = this.radius * 0.85;
    stepFlakes(this.flakes, dt, lim);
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

const FIR_HEIGHT: Record<string, number> = { Fir_A: 2.4, Fir_B: 3.0, Fir_C: 1.4 };

/** A kit fir scaled to height h. */
function pine(kit: Kit, h: number, variant: 'Fir_A' | 'Fir_B' | 'Fir_C' = 'Fir_A'): THREE.Group {
  const g = kit.clone(variant);
  g.scale.setScalar(h / (FIR_HEIGHT[variant] ?? 2.4));
  return g;
}

function place(parent: THREE.Object3D, obj: THREE.Object3D, x: number, y: number, z: number) {
  obj.position.set(x, y, z);
  parent.add(obj);
}

function buildDiorama(inner: THREE.Group, theme: GlobeTheme, r: number, kit: Kit): void {
  const y = r * 0.06;
  switch (theme) {
    case 'forest': {
      const firs = [
        [-0.45, -0.3, 1, 'Fir_B'],
        [0.4, -0.4, 0.85, 'Fir_A'],
        [-0.15, -0.55, 1.1, 'Fir_A'],
        [0.55, 0.15, 0.7, 'Fir_C'],
        [-0.55, 0.2, 0.75, 'Fir_C'],
      ] as const;
      for (const [x, z, s, v] of firs) place(inner, pine(kit, r * 0.55 * s, v), x * r, y, z * r);
      const house = kit.clone('House_A');
      house.scale.setScalar(r * 0.14);
      house.rotation.y = -0.3;
      place(inner, house, r * 0.12, y, r * 0.18);
      const tree = kit.clone('Tree_Big');
      tree.scale.setScalar(r * 0.1);
      place(inner, tree, -r * 0.3, y, r * 0.35);
      break;
    }
    case 'lakes': {
      const ice = flat(new THREE.CylinderGeometry(r * 0.5, r * 0.5, r * 0.02, 10), 0xa9c8e8, {
        roughness: 0.2,
      });
      place(inner, ice, r * 0.05, y, r * 0.05);
      place(inner, pine(kit, r * 0.5), -r * 0.6, y, -r * 0.2);
      place(inner, pine(kit, r * 0.42, 'Fir_C'), r * 0.6, y, -r * 0.35);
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
      place(inner, pine(kit, r * 0.35, 'Fir_C'), -r * 0.45, y + r * 0.58, 0);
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

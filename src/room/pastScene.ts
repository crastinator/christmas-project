import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { hingeAtBase, isMesh, type Kit } from '../render/kit';
import { softDotTexture } from '../render/softDot';
import { NIGHT, pastSky, wrap, yellow } from './pastLook';

/** The night fifty years ago on the Ice Mountain: brown fog, sky, and a weak moon behind him. */
export function pastNight(): THREE.Scene {
  const past = new THREE.Scene();
  past.background = new THREE.Color(NIGHT);
  past.fog = new THREE.Fog(NIGHT, 14, 95);
  past.add(new THREE.HemisphereLight(0xe2c79a, 0x4a3520, 1.0));
  const moon = new THREE.DirectionalLight(0xffe3b8, 0.9);
  moon.position.set(-6, 9, 7);
  past.add(moon, pastSky());
  return past;
}

/** The ledge he sits on and the Ice Mountain round it; the caller bakes and yellows it. */
export function iceMountain(kit: Kit): THREE.Group {
  const mountain = new THREE.Group();
  for (const [name, x, y, z, scale, turn] of [
    ['Memory_Ledge', 0, 0, 0, 1, Math.PI],
    ['Summit_Crown', -8.5, -4.5, -5, 2.7, 0.4],
    ['Summit_Crown', -13, -7, -16, 3.6, 2.1],
    ['Crag_B', -2.5, -0.3, 2.6, 1.1, 0.5],
    ['Crag_A', 2.3, -0.45, 2.9, 0.8, 1.9],
  ] as const) {
    mountain.add(placed(kit, name, x, y, z, scale, turn));
  }
  return mountain;
}

/** A kit model standing at a point. */
export function placed(
  kit: Kit,
  name: string,
  x: number,
  y: number,
  z: number,
  scale: number,
  turn = 0,
): THREE.Group {
  const o = kit.clone(name);
  o.position.set(x, y, z);
  o.scale.setScalar(scale);
  o.rotation.y = turn;
  return o;
}

/** The houses the star shines on, round a point in the valley. */
export function village(kit: Kit, x: number, y: number, z: number): THREE.Group {
  const houses = new THREE.Group();
  for (const [name, dx, dz, turn] of [
    ['House_A', -3.4, 1.5, 0.5],
    ['House_B', 0.4, -1.6, -0.2],
    ['House_C', 3.8, 1.2, -0.6],
    ['House_A', 6.2, -2.6, -0.9],
    ['House_B', -6.4, -2.2, 0.8],
  ] as const) {
    houses.add(placed(kit, name, x + dx, y, z + dz, 1.15, turn));
  }
  return houses;
}

/** Merges a finished landscape and fades it to an old photograph; lights stay as they are. */
export function yellowLand(kit: Kit, land: THREE.Group): void {
  kit.bake(land);
  land.traverse((o) => {
    if (isMesh(o) && !(o.material as THREE.Material).name.endsWith('_glow')) yellow(o);
  });
}

export interface GreenChild {
  root: THREE.Group;
  /** Hinged at the shoulder; at 0 it points straight up. */
  arm: THREE.Group | null;
}

/** The child, sitting at the origin and looking along -z. He keeps his colour. */
export function greenChild(kit: Kit): GreenChild {
  const root = kit.compact('Grinch_Child', ['Child_Arm']);
  root.rotation.y = Math.PI;
  root.updateMatrixWorld(true);
  const arm = root.getObjectByName('Child_Arm');
  return { root, arm: arm ? hingeAtBase(arm) : null };
}

const FLAKES = 260;

/** Snow round the ledge, which the wind carries past him, out over the valley. */
export class PastSnow {
  readonly points: THREE.Points;
  private readonly flakes: { x: number; y: number; z: number; speed: number }[] = [];

  constructor(rng: Rng) {
    for (let i = 0; i < FLAKES; i++) {
      this.flakes.push({
        x: rng.range(-9, 9),
        y: rng.range(-4, 8),
        z: rng.range(-16, 7),
        speed: rng.range(0.25, 0.55),
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLAKES * 3), 3));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xf3e2c0,
        size: 0.07,
        map: softDotTexture(),
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    this.points.frustumCulled = false;
  }

  /**
   * `gust`: how much further than the steady wind a gust has carried it, metres. `flown`: how far
   * the camera has flown along -z; the snow it leaves behind comes round again ahead of it.
   */
  update(t: number, gust = 0, flown = 0): void {
    const attr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.flakes.forEach((f, i) => {
      const y = -4 + wrap(f.y + 4 - t * f.speed, 12);
      const x = -9 + wrap(f.x + 9 + t * 0.9 + gust + Math.sin(t * 0.8 + i) * 0.15, 18);
      attr.setXYZ(i, x, y, 7 - wrap(7 - f.z - flown, 23) - flown);
    });
    attr.needsUpdate = true;
  }
}

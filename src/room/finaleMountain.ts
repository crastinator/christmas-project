import * as THREE from 'three';
import { createRng, type Rng } from '../core/rng';
import { glowSprite } from '../render/glow';
import { hingeAt, isMesh, type Kit } from '../render/kit';
import { PALETTE } from '../render/palette';
import { guidingStar, nightSky, pastStars, type GuidingStar } from './pastLook';
import { pastNight, PastSnow, placed, yellowLand } from './pastScene';
import { addValley, STAR, VILLAGE } from './valley';

/** The Grinch's cave: where its mouth stands, turned towards the star. */
export const CAVE = new THREE.Vector3(-3.6, 0, 3.2);
export const CAVE_TURN = Math.atan2(STAR.x - CAVE.x, STAR.z - CAVE.z);
/** The way out of the cave, towards the star. */
export const OUT = new THREE.Vector3(Math.sin(CAVE_TURN), 0, Math.cos(CAVE_TURN));

export const TABLE_TOP = 0.75;
/** Under the snow by this much, so feet and stools do not stand exactly on it. */
const SNOW = -0.015;

/** The mountain's scene and what moves in it, then and now. */
export interface FinaleMountain {
  scene: THREE.Scene;
  star: GuidingStar;
  snow: PastSnow;
  lantern: Lantern;
  /** The stools' places are the stage's. */
  stools: [THREE.Group, THREE.Group];
}

/** Fifty years ago: everything faded, and the star's light ends at the village. */
export function mountainThen(kit: Kit): FinaleMountain {
  const scene = pastNight();
  const rng = createRng(0x50).fork('finale');
  scene.add(pastStars(rng));
  return furnish(kit, scene, rng, true);
}

/** Tonight, in its own colours. */
export function mountainNow(kit: Kit): FinaleMountain {
  const night = 0x18213c;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(night);
  scene.fog = new THREE.Fog(night, 16, 110);
  scene.add(new THREE.HemisphereLight(0x93a9dd, 0x2a2c40, 1.15));
  const moon = new THREE.DirectionalLight(0xa9bfff, 0.7);
  moon.position.set(-6, 9, 5);
  scene.add(moon);
  scene.add(nightSky());
  const rng = createRng(0x50).fork('finale');
  const stars = pastStars(rng);
  (stars.material as THREE.PointsMaterial).color.setHex(0xdfe8ff);
  scene.add(stars);
  return furnish(kit, scene, rng, false);
}

function furnish(kit: Kit, scene: THREE.Scene, rng: Rng, faded: boolean): FinaleMountain {
  const land = new THREE.Group();
  land.name = 'Finale_Land';
  const put = (name: string, x: number, y: number, z: number, scale: number, turn = 0) =>
    land.add(placed(kit, name, x, y, z, scale, turn));
  put('Mountain_Terrace', 0, SNOW, 0, 1, Math.PI);
  put('Cave_Mouth', CAVE.x, 0, CAVE.z, 1, CAVE_TURN);
  put('Summit_Crown', -9.5, -2.5, 6.5, 2.2, 0.4);
  put('Summit_Crown', -10.5, -7, -4, 2.4, 2.1);
  put('Summit_Crown', 8.6, -3.4, 7.5, 1.9, 1.2);
  put('Crag_A', -5.4, -0.2, 0.2, 1.1, 0.5);
  put('Crag_C', 2.6, -0.15, 5.2, 0.9, 1.9);
  put('Crag_B', 5.9, -0.2, 3.9, 0.9, 1.1);
  put('Kucios_Table', 0, 0, 0, 1);
  put('Kucios_Bowl', -0.38, TABLE_TOP + 0.01, 0.06, 1);
  put('Kucios_Bowl', 0.38, TABLE_TOP + 0.01, 0.06, 1);
  put('Kucios_Hay', 0, TABLE_TOP, -0.17, 0.55);
  addValley(kit, land, rng);
  const stools: FinaleMountain['stools'] = [
    kit.compact('Grinch_Stool'),
    kit.compact('Grinch_Stool'),
  ];
  const lantern = new Lantern(kit);
  if (faded) {
    yellowLand(kit, land);
    for (const o of [...stools, lantern.root]) yellowLand(kit, o);
  } else kit.bake(land);
  const star = guidingStar(STAR, VILLAGE, 11);
  const snow = new PastSnow(rng);
  scene.add(land, ...stools, lantern.root, star.root, snow.points);
  return { scene, star, snow, lantern, stools };
}

/** The lantern he puts out for a guest: 0.335 m from its foot to the ring it is held by. */
export class Lantern {
  static readonly RING = 0.335;
  readonly root: THREE.Group;
  private glass: THREE.MeshStandardMaterial | null = null;
  private readonly flame: THREE.Group | null;
  private readonly glow = glowSprite(PALETTE.warm, 1.1, 0);
  private readonly light = new THREE.PointLight(PALETTE.warm, 0, 9, 1.7);

  constructor(kit: Kit) {
    this.root = kit.compact('Table_Lantern', ['Table_Lantern_Glass', 'Table_Lantern_Flame']);
    const glass = this.root.getObjectByName('Table_Lantern_Glass');
    const flame = this.root.getObjectByName('Table_Lantern_Flame');
    this.flame = flame ? hingeAt(flame, new THREE.Vector3(0, 0.07, 0)) : null;
    glass?.traverse((o) => {
      if (!isMesh(o)) return;
      this.glass = o.material as THREE.MeshStandardMaterial;
      // See-through, or the flame inside would never show.
      this.glass.setValues({ transparent: true, opacity: 0.45, depthWrite: false });
    });
    this.glow.position.y = 0.13;
    this.light.position.y = 0.2;
    this.root.add(this.glow, this.light);
  }

  /** 0 = out, 1 = burning; `t` only makes it flicker. */
  burn(k: number, t: number): void {
    const flicker = 1 + Math.sin(t * 11) * 0.04 + Math.sin(t * 7.3) * 0.05;
    if (this.glass) this.glass.emissiveIntensity = 1.6 * k * flicker;
    if (this.flame) {
      this.flame.visible = k > 0.02;
      this.flame.scale.setScalar(Math.max(0.01, k));
    }
    this.glow.material.opacity = 0.6 * k * flicker;
    this.light.intensity = 2.2 * k * flicker;
  }
}

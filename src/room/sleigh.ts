import * as THREE from 'three';
import { hingeAt, isMesh, type Kit } from '../render/kit';

/** Two pairs in front of the sleigh (which faces +z), metres. */
const TEAM = [
  [-0.5, 2.55],
  [0.5, 2.55],
  [-0.5, 4.35],
  [0.5, 4.35],
] as const;
/** Where the legs join a reindeer's body (Sleigh_Deer in art/blender/kit.py). */
const LEGS = [
  ['Deer_Front', new THREE.Vector3(0, 0.85, 0.33), -1],
  ['Deer_Hind', new THREE.Vector3(0, 0.85, -0.36), 1],
] as const;

/** Santa's sleigh and its reindeer; origin on the ground under the sleigh, facing +z. */
export class Sleigh {
  readonly root = new THREE.Group();
  private readonly deer: { body: THREE.Group; legs: { hinge: THREE.Group; way: number }[] }[] = [];

  private readonly rider: THREE.Group;

  constructor(kit: Kit) {
    const rider = kit.compact('Santa_Rider');
    this.rider = rider;
    rider.position.set(0, -0.38, -0.25);
    this.root.add(kit.compact('Santa_Sleigh'), rider);
    for (const [x, z] of TEAM) {
      const body = kit.compact(
        'Sleigh_Deer',
        LEGS.map(([name]) => name),
      );
      const legs = LEGS.flatMap(([name, at, way]) => {
        const leg = body.getObjectByName(name);
        return leg ? [{ hinge: hingeAt(leg, at), way }] : [];
      });
      body.position.set(x, 0, z);
      this.root.add(body);
      this.deer.push({ body, legs });
    }
  }

  /** Whether Santa sits in it. */
  board(on: boolean): void {
    this.rider.visible = on;
  }

  /** `air` 1 = galloping through the sky, 0 = standing on the snow. */
  run(t: number, air: number): void {
    this.deer.forEach(({ body, legs }, i) => {
      const step = t * 7 + i * 1.3;
      body.position.y = Math.sin(step) * 0.07 * air;
      body.rotation.x = Math.cos(step) * 0.05 * air;
      for (const { hinge, way } of legs) {
        hinge.rotation.x = way * (0.75 + Math.sin(step) * 0.4) * air;
      }
    });
  }

  /** One dark shape against the sky. */
  silhouette(color: number): void {
    const dark = new THREE.MeshBasicMaterial({ color, fog: false });
    this.root.traverse((o) => {
      if (isMesh(o)) o.material = dark;
    });
  }
}

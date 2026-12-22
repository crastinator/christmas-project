import * as THREE from 'three';
import type { Kit } from '../render/kit';

/** The closed front of the desk's drawer in room.glb (build_desk in art/blender/room.py). */
const CLOSED = new THREE.Vector3(1.7, 0.571, -0.647);
/** How far it slides out, towards the room. */
const SLIDE = 0.25;
/** The drawer has cleared its back board, which stands in the desk's front. */
const CLEAR = 0.05;
/** The knob on the front, from the drawer's origin. */
const KNOB = new THREE.Vector3(0, 0.069, 0.02);
/** The middle of the visible part of the floor, from the drawer's origin. */
const INSIDE = new THREE.Vector3(0, 0.029, -0.13);

/**
 * The drawer of Santa's desk for the memory cutscenes: kit.py's Desk_Drawer laid over the closed
 * front that is part of the room, so the idle room pays nothing for it. Closed it looks the same.
 */
export class DeskDrawer {
  readonly root = new THREE.Group();
  /** Where things in the drawer go (its floor); it slides with it. */
  readonly inside = new THREE.Group();
  private readonly box = new THREE.Group();
  private readonly back: THREE.Object3D | undefined;

  constructor(kit: Kit) {
    const model = kit.compact('Desk_Drawer', ['Desk_Drawer_Back']);
    this.back = model.getObjectByName('Desk_Drawer_Back');
    this.inside.position.copy(INSIDE);
    this.box.add(model, this.inside);
    this.root.add(this.box);
    if (this.back) this.root.add(this.back);
    this.root.position.copy(CLOSED);
    this.open(0);
  }

  /** 0 = closed, 1 = out as far as it goes. */
  open(k: number): void {
    this.box.position.z = k * SLIDE;
    this.inside.visible = k > 0;
    if (this.back) this.back.visible = this.box.position.z > CLEAR;
  }

  /** The knob, in the room's coordinates. */
  knob(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(CLOSED).add(KNOB).add(this.box.position);
  }
}

import type * as THREE from 'three';
import type { Kit } from '../render/kit';
import type { DeskDrawer } from './deskDrawer';

/** On the top edge of the shut drawer's front, from the drawer's origin (src/room/deskDrawer.ts). */
const PLACE = [-0.11, 0.1405, 0.004] as const;

/**
 * The corner of the child's letter that has stuck out of the drawer ever since it was shut in it;
 * it slides with the drawer.
 */
export function letterCorner(kit: Kit, drawer: DeskDrawer): THREE.Group {
  const corner = kit.compact('Letter_Corner');
  corner.position.set(...PLACE);
  corner.rotation.y = 0.12;
  // Not in `inside`, which is hidden while the drawer is shut.
  drawer.inside.parent?.add(corner);
  return corner;
}

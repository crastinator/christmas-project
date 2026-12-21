import type { Point } from './types';

/**
 * Hand-authored pieces of the first globe (PLAN §3.7, hybrid generator). Coordinates are local:
 * +z points towards the globe centre (the side the elf comes from), metres.
 */

/** Village plaza around the Christmas tree in the middle of the globe. */
export const VILLAGE = {
  plazaRadius: 2.6,
  treeRadius: 1.25,
  /** Lamps around the plaza, polar (angle offset in radians, distance). */
  lamps: [
    { a: Math.PI * 0.25, r: 3.3 },
    { a: Math.PI * 0.75, r: 3.3 },
    { a: Math.PI * 1.25, r: 3.3 },
    { a: Math.PI * 1.75, r: 3.3 },
  ],
  houseDistance: 6.1,
  /** House footprint: two circles along its width keep the elf off the walls. */
  houseHalfWidth: 0.55,
  houseRadius: 0.95,
  /** Door step distance in front of the house centre. */
  doorDistance: 1.75,
  /** Smallest angle between houses and between a house and a site (radians). */
  houseSpacing: (Math.PI * 70) / 180,
  siteSpacing: (Math.PI * 52) / 180,
} as const;

/** Three bell posts in a clearing and the stone with the order carved on it. */
export const BELL_GROVE = {
  clearing: 3.3,
  posts: [
    { x: -1.5, z: 0 },
    { x: 0, z: 0 },
    { x: 1.5, z: 0 },
  ] satisfies Point[],
  /** The bell hangs this far in front of its post. */
  bellOffset: 0.5,
  /** Where the elf stands to ring a bell, in front of the post. */
  ringDistance: 1.25,
  stone: { x: 2.7, z: 1.3 } satisfies Point,
  stoneRadius: 0.55,
} as const;

/** Round fenced pen with a gate towards the centre and the sleeping reindeer inside. */
export const REINDEER_PEN = {
  clearing: 3.2,
  radius: 1.9,
  segments: 12,
  /** Fence segments left out at the gate (centred on +z). */
  gate: 2,
  hay: { x: 0.6, z: -0.9 } satisfies Point,
} as const;

/**
 * The way to the lone house. The origin is the middle of the barrier; the glade lies on its +z
 * side and the house behind it.
 */
export const GLADE = {
  /** From the globe's centre to the barrier and to the lone house. */
  barrierDistance: 6.6,
  houseDistance: 9.9,
  /** Half the width of the way in, and how far it runs to both sides of the barrier. */
  wayHalf: 1,
  wayFront: 0.6,
  wayBack: 2.2,
  barrier: { half: 1.8, step: 0.6, r: 0.45 },
  /** An arc, open to the plaza: far enough apart that the elf only ever reaches one. */
  trees: [
    { x: -3.6, z: 1 },
    { x: -1.35, z: 2.3 },
    { x: 1.35, z: 2.3 },
    { x: 3.6, z: 1 },
  ] satisfies Point[],
  treeRadius: 0.55,
  centre: { x: 0, z: 2.7 } satisfies Point,
  /** Open ground: around the centre and around each tree. */
  clearing: 2.6,
  treeClearing: 1.6,
  /** Smallest angle between the glade and a site or a house (radians). */
  siteSpacing: (Math.PI * 66) / 180,
  houseSpacing: (Math.PI * 70) / 180,
} as const;

export const SITE_DISTANCE = { min: 6.6, max: 7.4 } as const;

/** Rotates a local template point by the site's heading and moves it to the site centre. */
export function place(site: Point & { rotY: number }, local: Point): Point {
  const c = Math.cos(site.rotY);
  const s = Math.sin(site.rotY);
  return { x: site.x + local.x * c + local.z * s, z: site.z - local.x * s + local.z * c };
}

/** Heading whose local +z points from (x, z) towards the globe centre. */
export function facingCentre(x: number, z: number): number {
  return Math.atan2(-x, -z);
}

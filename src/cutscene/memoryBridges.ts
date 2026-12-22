import { OPENING, OPENING_CUES, OPENING_SHOTS, type MemoryDef } from './memory';
import type { ShotPose } from './timeline';

/**
 * Memory III (docs/ISTORIJA.md "Kat-scenos"), after the bridges: fifty years ago the child's
 * letter flies over the ice bridges, almost falls into the fog, and reaches Santa's desk. He
 * reads it and follows his map north until nothing is drawn on it any more; there his mitten stops.
 * He shuts the letter in the drawer. Now he stands in the same place, and a yellowed corner of the
 * letter still sticks out.
 *
 * Two places of the past (src/room/bridgesMemory.ts): the flight has coordinates of its own, the
 * letter flying along -z; the study then is laid out in the room's, so the cut from the drawer
 * fifty years ago to the drawer now is the same framing.
 */
/** Stage timing, seconds from the start; the stage animates as a function of time. */
export const B = {
  ...OPENING,
  /** The wind drops, the letter sinks towards the fog, and a gust takes it up again. */
  fall: 6.0,
  gust: 7.5,
  /** The cut from the flight into the study fifty years ago. */
  study: 10.2,
  /** The letter comes to rest on the desk. */
  land: 11.7,
  /** Santa's right hand takes it, and he bows his head over it. */
  take: 12.3,
  read: 13.6,
  /** The letter sinks; his left hand goes to the map, over it, and stops where it is empty. */
  lower: 15.6,
  trace: 16.0,
  stop: 18.1,
  /** The hand leaves the map; the drawer opens, takes the letter and is shut. */
  leave: 20.0,
  open: 20.8,
  opened: 21.5,
  drop: 21.9,
  dropped: 22.5,
  shut: 22.8,
  closed: 23.4,
  /** The cut to the study now. */
  present: 24.3,
  /** The camera leaves the drawer for the old globe, which goes out. */
  leaveDrawer: 27.2,
  sleep: 27.6,
  end: 29.0,
} as const;

/** The drawer, fifty years ago and now: one framing for both sides of the cut. */
const DRAWER: ShotPose = { position: [1.22, 1.12, 0.62], target: [1.68, 0.68, -0.66], fov: 40 };
const DRAWER_PORTRAIT: ShotPose = {
  position: [1.36, 1.16, 0.7],
  target: [1.72, 0.76, -0.66],
  fov: 52,
};
/** How far the camera flies with the letter, metres. */
export const FLIGHT = 17;

export const MEMORY_III: MemoryDef = {
  id: 'memory-bridges',
  duration: B.end,
  // The camera glides in from the room shot and back out to it.
  fadeIn: false,
  fadeOut: false,
  shots: [
    ...OPENING_SHOTS,
    {
      // With the letter over the abyss, towards the star and the one lit window.
      at: B.past,
      move: 0,
      pose: { position: [0, 1.1, 3.2], target: [0.9, 0.55, -12], fov: 42 },
      drift: { position: [0, 1.1, 3.2 - FLIGHT], target: [0.9, 0.55, -12 - FLIGHT], fov: 42 },
      portrait: { position: [0, 1.0, 3.6], target: [0.6, 0.75, -12], fov: 56 },
      portraitDrift: {
        position: [0, 1.0, 3.6 - FLIGHT],
        target: [0.6, 0.75, -12 - FLIGHT],
        fov: 56,
      },
    },
    {
      // Santa from behind at his desk, by the candle.
      at: B.study,
      move: 0,
      pose: { position: [0.6, 1.95, 1.05], target: [1.62, 1.12, -0.9], fov: 44 },
      drift: { position: [0.66, 1.92, 0.9], target: [1.62, 1.12, -0.9], fov: 44 },
      portrait: { position: [0.75, 1.95, 1.75], target: [1.78, 1.1, -0.9], fov: 54 },
      portraitDrift: { position: [0.8, 1.93, 1.6], target: [1.78, 1.1, -0.9], fov: 54 },
    },
    {
      // Over his shoulder, down on the map.
      at: B.lower - 0.2,
      move: 1.7,
      pose: { position: [1.28, 2.05, -0.35], target: [1.62, 0.78, -1.0], fov: 40 },
      drift: { position: [1.3, 1.94, -0.42], target: [1.62, 0.78, -1.03], fov: 40 },
      portrait: { position: [1.35, 2.02, -0.05], target: [1.64, 0.78, -1.0], fov: 52 },
      portraitDrift: { position: [1.35, 1.94, -0.15], target: [1.64, 0.78, -1.02], fov: 52 },
    },
    {
      // Down to the drawer.
      at: B.leave,
      move: 1.3,
      pose: DRAWER,
      portrait: DRAWER_PORTRAIT,
    },
    {
      // The same place now, and slowly in on what sticks out of the drawer.
      at: B.present,
      move: 0,
      pose: DRAWER,
      drift: { position: [1.42, 0.92, 0.0], target: [1.62, 0.7, -0.66], fov: 36 },
      portrait: DRAWER_PORTRAIT,
      portraitDrift: { position: [1.48, 0.94, 0.08], target: [1.64, 0.73, -0.66], fov: 46 },
    },
    {
      // Off Santa and the corner before the end, when they are gone at once.
      at: B.leaveDrawer,
      move: 1.5,
      pose: { position: [1.12, 1.06, -0.3], target: [1.25, 0.95, -0.8], fov: 32 },
      portrait: { position: [1.14, 1.12, -0.12], target: [1.27, 0.97, -0.8], fov: 44 },
    },
  ],
  lines: [
    { at: 4.9, until: 9.7, key: 'memory.bridges.line1' },
    { at: 14.8, until: 23.2, key: 'memory.bridges.line2' },
    { at: 24.8, until: 28.6, key: 'memory.bridges.line3' },
  ],
  cues: [
    ...OPENING_CUES,
    { at: 5.2, id: 'ropes' },
    { at: B.study, id: 'study' },
    { at: B.take, id: 'letterTaken' },
    { at: B.open, id: 'drawerOpen' },
    // Its knock comes 0.87 s into the sound (art/audio/memory.py).
    { at: B.closed - 0.87, id: 'drawerShut' },
    { at: B.present, id: 'present' },
    ...[25.0, 26.0, 27.0, 28.0].map((at) => ({ at, id: 'tick' as const })),
  ],
};

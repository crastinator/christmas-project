import { OPENING, OPENING_CUES, OPENING_SHOTS, type MemoryDef } from './memory';

/**
 * Memory I (docs/ISTORIJA.md "Kat-scenos"), after the forest: an old yellowed globe wakes on
 * Santa's desk and the camera goes into it. Fifty years ago a small green child sits on a ledge of
 * the Ice Mountain and reaches for the Guiding Star, whose light ends before it gets to him. Back in
 * the study Santa stands at the dark window with his back to us; only the glass shows his face. He
 * looks out, says nothing and turns away.
 *
 * The first two shots and the last are in room coordinates. The ones between are in the past's
 * own scene (src/room/forestMemory.ts): the child at the origin, looking along -z.
 */
/** Stage timing, seconds from the start; the stage animates as a function of time. */
export const M = {
  ...OPENING,
  /** The cut back to the study. */
  present: 17.8,
  reach: 12.2,
  reached: 13.8,
  lower: 15.4,
  lowered: 16.7,
  /** Santa turns from the window, and is out of the picture. */
  turn: 21.4,
  gone: 23.0,
  sleep: 22.6,
  end: 24.2,
} as const;

export const MEMORY_I: MemoryDef = {
  id: 'memory-forest',
  duration: M.end,
  // The camera glides in from the room shot and back out to it.
  fadeIn: false,
  fadeOut: false,
  shots: [
    ...OPENING_SHOTS,
    {
      // The mountain, and how small he is on it.
      at: M.past,
      move: 0,
      pose: { position: [1.3, 2.3, 11], target: [1.6, 1.3, -8], fov: 44 },
      drift: { position: [1.2, 2.0, 9.2], target: [1.7, 1.2, -8], fov: 44 },
      portrait: { position: [0.5, 1.2, 4.2], target: [0.5, 0.75, -4], fov: 50 },
      portraitDrift: { position: [0.45, 1.1, 3.7], target: [0.55, 0.75, -4], fov: 50 },
    },
    {
      // Over his shoulder: the star, its light, and his hand.
      at: 10.0,
      move: 2.4,
      pose: { position: [0.5, 0.85, 2.3], target: [1.35, 0.6, -10], fov: 40 },
      drift: { position: [0.45, 0.82, 2.05], target: [1.4, 0.62, -10], fov: 40 },
      portrait: { position: [-0.25, 0.7, 2.7], target: [1.9, 1.35, -10], fov: 50 },
      portraitDrift: { position: [-0.25, 0.66, 2.4], target: [2.0, 1.45, -10], fov: 50 },
    },
    {
      // The study's window: the empty place in the sky, and who is looking at it.
      at: M.present,
      move: 0,
      pose: { position: [-0.35, 1.62, 0.45], target: [0.18, 1.74, -2.4], fov: 40 },
      drift: { position: [-0.33, 1.62, 0.25], target: [0.2, 1.74, -2.4], fov: 40 },
      portrait: { position: [-0.05, 1.62, 0.8], target: [0.24, 1.66, -2.4], fov: 54 },
      portraitDrift: { position: [-0.04, 1.62, 0.65], target: [0.24, 1.66, -2.4], fov: 54 },
    },
  ],
  lines: [
    { at: 4.9, until: 9.9, key: 'memory.forest.line1' },
    { at: 10.4, until: 15.6, key: 'memory.forest.line2' },
    { at: 18.2, until: 23.6, key: 'memory.forest.line3' },
  ],
  cues: [
    ...OPENING_CUES,
    // The tune is written to break off as the hand comes down (art/audio/memory.py).
    { at: 9.8, id: 'musicBox' },
    { at: M.present, id: 'present' },
    ...[18.6, 19.6, 20.6, 21.6, 22.6, 23.6].map((at) => ({ at, id: 'tick' as const })),
  ],
};

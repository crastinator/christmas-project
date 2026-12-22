import type { CutsceneDef } from './timeline';

/**
 * Memory I (docs/ISTORIJA.md "Kat-scenos"), after the forest: an old yellowed globe wakes on
 * Santa's desk and the camera goes into it. Fifty years ago a small green child sits on a ledge of
 * the Ice Mountain and reaches for the Guiding Star, whose light ends before it gets to him. Back in
 * the study Santa stands at the dark window with his back to us; only the glass shows his face. He
 * looks out, says nothing and turns away.
 *
 * The first two shots and the last are in room coordinates. The ones between are in the past's
 * own scene (src/room/memoryStage.ts): the child at the origin, looking along -z.
 */
export type MemoryCue = 'wake' | 'enter' | 'past' | 'musicBox' | 'present' | 'tick';

/** Stage timing, seconds from the start; the stage animates as a function of time. */
export const M = {
  /** The camera glides from the room shot to the desk. */
  glide: 2.0,
  wake: 0.9,
  enter: 2.9,
  /** Cuts into the past and back to the study. */
  past: 4.4,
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

export const MEMORY_I: CutsceneDef<MemoryCue> = {
  id: 'memory-forest',
  duration: M.end,
  // The camera glides in from the room shot and back out to it.
  fadeIn: false,
  fadeOut: false,
  shots: [
    {
      // The old globe on the pile of letters.
      at: 0,
      move: 0,
      pose: { position: [1.12, 1.1, -0.2], target: [1.28, 0.9, -0.8], fov: 34 },
      portrait: { position: [1.14, 1.12, -0.12], target: [1.28, 0.9, -0.8], fov: 46 },
    },
    {
      // Into the glass.
      at: M.enter,
      move: M.past - M.enter,
      pose: { position: [1.255, 0.95, -0.61], target: [1.28, 0.915, -0.8], fov: 34 },
      portrait: { position: [1.255, 0.95, -0.61], target: [1.28, 0.915, -0.8], fov: 46 },
    },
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
    { at: M.wake, id: 'wake' },
    { at: M.enter, id: 'enter' },
    { at: M.past, id: 'past' },
    // The tune is written to break off as the hand comes down (art/audio/memory.py).
    { at: 9.8, id: 'musicBox' },
    { at: M.present, id: 'present' },
    ...[18.6, 19.6, 20.6, 21.6, 22.6, 23.6].map((at) => ({ at, id: 'tick' as const })),
  ],
};

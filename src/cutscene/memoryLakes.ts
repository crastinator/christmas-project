import { OPENING, OPENING_CUES, OPENING_SHOTS, type MemoryDef } from './memory';

/**
 * Memory II (docs/ISTORIJA.md "Kat-scenos"), after the lakes: on the same ledge of the Ice Mountain
 * the small green child writes a letter by a stub of candle. There is no post up there, so he holds
 * it over his head and the wind takes it, over the frozen lakes towards the star. Back in the study
 * Santa pulls out a drawer; the letter lies in it. He reaches for it, does not touch it, and shuts
 * the drawer again.
 *
 * The opening and the study are in room coordinates, the past in a scene of its own
 * (src/room/lakesMemory.ts): the child at the origin, looking along -z.
 */
/** Stage timing, seconds from the start; the stage animates as a function of time. */
export const M = {
  ...OPENING,
  /** The pen is put down and the letter lifted over his head. */
  lift: 9.4,
  lifted: 11.2,
  /** The gust: the candle goes out and the letter goes. */
  gust: 12.1,
  release: 12.5,
  /** The letter is a speck under the star. */
  far: 18.2,
  /** The cut back to the study. */
  present: 18.4,
  pull: 19.7,
  pulled: 21.0,
  /** His hand goes out to the letter, stops short of it, and comes back to the knob. */
  reach: 21.5,
  reached: 22.4,
  back: 22.9,
  push: 23.7,
  shut: 24.6,
  /** The camera leaves him for the old globe, which goes out. */
  leave: 24.6,
  sleep: 24.8,
  end: 26.6,
} as const;

export const MEMORY_II: MemoryDef = {
  id: 'memory-lakes',
  duration: M.end,
  // The camera glides in from the room shot and back out to it.
  fadeIn: false,
  fadeOut: false,
  shots: [
    ...OPENING_SHOTS,
    {
      // The letter on the stone, his hand and the candle. The targets lie far past them, as the
      // next shot's does, or the camera would swing off him on the way there.
      at: M.past,
      move: 0,
      pose: { position: [1.12, 1.35, 1.25], target: [-3.2, -3.65, -5.2], fov: 38 },
      drift: { position: [1.05, 1.22, 1.08], target: [-2.67, -3.14, -4.92], fov: 38 },
      portrait: { position: [1.1, 1.45, 1.35], target: [-2.82, -3.95, -5.45], fov: 46 },
      portraitDrift: { position: [0.95, 1.35, 1.2], target: [-2.37, -3.53, -5.12], fov: 46 },
    },
    {
      // Behind him: the hand with the letter against the sky, the lakes, the star.
      at: 9.2,
      move: 2.2,
      pose: { position: [-0.35, 0.95, 2.6], target: [0.75, 0.55, -6], fov: 42 },
      portrait: { position: [-0.3, 0.8, 3.0], target: [0.9, 0.75, -6], fov: 52 },
    },
    {
      // He stays behind, smaller and smaller, his hand still up.
      at: M.release,
      move: 6,
      pose: { position: [-0.8, 3.0, 9], target: [5.0, -0.4, -14], fov: 44 },
      portrait: { position: [0.6, 3.2, 9.5], target: [4.8, -0.2, -14], fov: 62 },
    },
    {
      // The desk: Santa from behind, the drawer, the candle.
      at: M.present,
      move: 0,
      pose: { position: [0.95, 1.8, 1.45], target: [1.8, 0.9, -0.4], fov: 42 },
      portrait: { position: [1.05, 1.95, 1.9], target: [1.93, 0.95, -0.3], fov: 54 },
    },
    {
      // Closer, over his arm: what lies in the drawer.
      at: 20.4,
      move: 1.3,
      pose: { position: [1.22, 1.55, 0.5], target: [1.74, 0.68, -0.48], fov: 38 },
      drift: { position: [1.25, 1.5, 0.42], target: [1.74, 0.67, -0.48], fov: 38 },
      portrait: { position: [1.3, 1.65, 0.6], target: [1.76, 0.66, -0.48], fov: 46 },
      portraitDrift: { position: [1.32, 1.6, 0.52], target: [1.76, 0.65, -0.48], fov: 46 },
    },
    {
      // The old globe, as it was found, going out.
      at: M.leave,
      move: 1.5,
      pose: { position: [1.12, 1.1, -0.2], target: [1.28, 0.9, -0.8], fov: 34 },
      portrait: { position: [1.14, 1.12, -0.12], target: [1.28, 0.9, -0.8], fov: 46 },
    },
  ],
  lines: [
    { at: 4.9, until: 9.9, key: 'memory.lakes.line1' },
    { at: 10.9, until: 17.7, key: 'memory.lakes.line2' },
    { at: 19.0, until: 25.4, key: 'memory.lakes.line3' },
  ],
  cues: [
    ...OPENING_CUES,
    { at: 5.0, id: 'quill' },
    { at: 7.2, id: 'quill' },
    // The tune memory I broke off goes on from there, away with the letter (art/audio/memory.py).
    { at: 9.8, id: 'musicBoxAway' },
    { at: M.gust, id: 'letterGone' },
    { at: M.present, id: 'present' },
    { at: M.pull, id: 'drawerOpen' },
    { at: M.push, id: 'drawerShut' },
    ...[19.2, 20.2, 21.2, 22.2, 23.2, 24.2, 25.2, 26.2].map((at) => ({ at, id: 'tick' as const })),
  ],
};

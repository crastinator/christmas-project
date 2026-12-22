import { OPENING, OPENING_CUES, OPENING_SHOTS, type MemoryDef } from './memory';

/**
 * The finale (docs/ISTORIJA.md "Kat-scenos"), after the Grinch's cave: memory IV and the end of the
 * story in one. Fifty years ago the child lays a table for two and holds up a lantern, and the
 * sleigh flies past. Tonight the twelve shards become a star again, its light reaches the Ice
 * Mountain for the first time, and Santa comes, fifty years late.
 *
 * The study's shots are in room coordinates. The mountain, then and now, has its own
 * (src/room/finaleMountain.ts): the table at the origin, the valley and the star towards -z.
 */
/** Stage timing, seconds from the start; the stage animates as a function of time. */
export const F = {
  ...OPENING,
  /** The sleigh of fifty years ago comes into the sky and is gone. */
  sleighIn: 9.6,
  sleighOut: 14.2,
  /** He takes the lantern from the table, holds it up, lets it sink; it goes out. */
  take: 9.5,
  lift: 10.6,
  lifted: 11.6,
  sink: 13.6,
  sunk: 14.7,
  out: 14.4,
  /** The cut back to the study: the shards gather, and the star is whole. */
  present: 15.8,
  gather: 16.4,
  whole: 19.0,
  /** The clock's hands meet and it begins to strike. */
  midnight: 22.2,
  /** Santa turns from the window with the old letter in his hand. */
  turn: 22.8,
  turned: 24.4,
  /** The mountain tonight, out of the mouth of the cave. */
  mountain: 26.2,
  /** The star's light leaves the village and climbs to him. */
  climb: 26.8,
  reached: 29.6,
  shade: 29.0,
  shaded: 29.9,
  /** His face. */
  face: 31.2,
  lowered: 33.0,
  /** He sees what is coming down the light. */
  sees: 33.4,
  land: 35.2,
  landed: 38.4,
  /** The two of them. */
  meet: 39.2,
  /** Closer: the second stool. */
  stool: 43.6,
  push: 46.6,
  pushed: 47.9,
  /** Both at the table. */
  table: 49.6,
  /** The study's window again, the star in it. */
  home: 55.8,
  end: 57.6,
} as const;

const HOME = {
  pose: { position: [-0.42, 1.86, 0.45], target: [-0.1, 1.78, -2.4], fov: 42 },
  portrait: { position: [-0.5, 1.86, 0.7], target: [-0.3, 1.72, -2.4], fov: 60 },
} as const;

export const FINALE: MemoryDef = {
  id: 'finale',
  duration: F.end,
  fadeIn: false,
  fadeOut: false,
  shots: [
    ...OPENING_SHOTS,
    {
      // A table for two on a bare mountain, and one small guest-in-waiting.
      at: F.past,
      move: 0,
      pose: { position: [0.5, 1.95, 5.0], target: [1.0, 0.75, -6], fov: 42 },
      drift: { position: [0.45, 1.85, 4.2], target: [1.0, 0.75, -6], fov: 42 },
      portrait: { position: [-0.35, 2.2, 7.4], target: [0.9, 1.3, -6], fov: 60 },
      portraitDrift: { position: [-0.35, 2.1, 6.8], target: [0.9, 1.3, -6], fov: 60 },
    },
    {
      // Over his shoulder: the lantern, and the sleigh crossing the star.
      at: 9.0,
      move: 2.2,
      pose: { position: [-0.9, 1.45, 2.7], target: [2.1, 1.85, -10], fov: 40 },
      drift: { position: [-0.9, 1.42, 2.45], target: [2.2, 1.9, -10], fov: 40 },
      portrait: { position: [-1.0, 1.4, 3.1], target: [1.1, 2.6, -10], fov: 54 },
      portraitDrift: { position: [-1.0, 1.38, 2.85], target: [1.2, 2.65, -10], fov: 54 },
    },
    {
      // The prologue's first picture, played backwards.
      at: F.present,
      move: 0,
      pose: { position: [-0.46, 2.17, -1.7], target: [-0.25, 3.0, -13.5], fov: 40 },
      drift: { position: [-0.47, 2.16, -1.35], target: [-0.25, 2.95, -13.5], fov: 42 },
      portrait: { position: [-0.49, 2.18, -2.0], target: [-0.25, 3.05, -13.5], fov: 58 },
      portraitDrift: { position: [-0.49, 2.17, -1.85], target: [-0.25, 3.0, -13.5], fov: 60 },
    },
    {
      // Back into the room: Santa in the star's light, the clock at midnight.
      at: 20.2,
      move: 2.0,
      pose: { position: [-0.35, 1.86, 0.95], target: [0.5, 1.66, -2.4], fov: 42 },
      drift: { position: [-0.33, 1.85, 0.72], target: [0.52, 1.66, -2.4], fov: 42 },
      portrait: { position: [-0.35, 1.86, 1.4], target: [0.38, 1.62, -2.4], fov: 60 },
      portraitDrift: { position: [-0.34, 1.85, 1.2], target: [0.4, 1.62, -2.4], fov: 60 },
    },
    {
      // Out of the dark of the cave, behind him.
      at: F.mountain,
      move: 0,
      pose: { position: [-4.42, 1.25, 5.55], target: [3.4, 2.35, -16], fov: 46 },
      drift: { position: [-4.3, 1.25, 5.2], target: [3.4, 2.35, -16], fov: 46 },
      portrait: { position: [-4.5, 1.25, 5.75], target: [3.0, 2.6, -16], fov: 60 },
      portraitDrift: { position: [-4.4, 1.25, 5.45], target: [3.0, 2.6, -16], fov: 60 },
    },
    {
      // Round to the other side: his whole face, for the first time.
      at: F.face,
      move: 0,
      pose: { position: [-2.6, 1.62, 0.7], target: [-3.45, 1.52, 2.2], fov: 34 },
      drift: { position: [-2.72, 1.62, 0.9], target: [-3.48, 1.54, 2.2], fov: 34 },
      portrait: { position: [-2.65, 1.6, 0.6], target: [-3.68, 1.42, 2.25], fov: 42 },
      portraitDrift: { position: [-2.77, 1.6, 0.8], target: [-3.69, 1.44, 2.25], fov: 42 },
    },
    {
      // This time it turns.
      at: F.land,
      move: 0,
      pose: { position: [-3.3, 1.8, 0.4], target: [3.0, 2.7, -6.5], fov: 46 },
      drift: { position: [-3.2, 1.75, 0.35], target: [3.8, 2.0, -3.4], fov: 46 },
      portrait: { position: [-3.0, 1.75, 1.0], target: [4.4, 2.4, -4.6], fov: 62 },
      portraitDrift: { position: [-2.9, 1.7, 0.9], target: [4.4, 1.6, -0.9], fov: 62 },
      stillAtDrift: true,
    },
    {
      // Face to face.
      at: F.meet,
      move: 0,
      pose: { position: [-0.75, 1.78, -1.95], target: [2.0, 1.32, -0.7], fov: 38 },
      drift: { position: [-0.6, 1.76, -1.85], target: [2.0, 1.32, -0.7], fov: 38 },
      portrait: { position: [-1.15, 1.8, -2.25], target: [2.2, 1.18, -0.8], fov: 46 },
      portraitDrift: { position: [-1.0, 1.78, -2.15], target: [2.2, 1.18, -0.8], fov: 46 },
    },
    {
      // The stool.
      at: F.stool,
      move: 0,
      pose: { position: [1.35, 1.35, -5.7], target: [1.25, 0.8, -0.6], fov: 38 },
      drift: { position: [1.3, 1.33, -5.35], target: [1.2, 0.8, -0.6], fov: 38 },
      portrait: { position: [1.3, 1.4, -6.7], target: [1.25, 0.75, -0.6], fov: 56 },
      portraitDrift: { position: [1.28, 1.38, -6.3], target: [1.22, 0.75, -0.6], fov: 56 },
    },
    {
      // A table for two, both places taken. Up and away.
      at: F.table,
      move: 0,
      pose: { position: [0.0, 1.5, 3.4], target: [0.6, 1.35, -6], fov: 42 },
      drift: { position: [-0.4, 4.4, 10.5], target: [2.2, 1.6, -10], fov: 42 },
      portrait: { position: [0.1, 1.5, 5.2], target: [0.7, 1.6, -6], fov: 58 },
      portraitDrift: { position: [-0.4, 4.4, 11.5], target: [2.2, 2.2, -10], fov: 56 },
    },
    { at: F.home, move: 0, ...HOME },
  ],
  lines: [
    { at: 4.9, until: 9.5, key: 'memory.cave.line1' },
    { at: 11.0, until: 15.2, key: 'memory.cave.line2' },
    { at: 17.6, until: 21.8, key: 'memory.cave.line3' },
    { at: 26.7, until: 30.7, key: 'memory.cave.line4' },
    { at: 39.8, until: 43.4, key: 'memory.cave.line5' },
    { at: 44.4, until: 49.1, key: 'memory.cave.line6' },
  ],
  cues: [
    ...OPENING_CUES,
    { at: 5.4, id: 'musicBox' },
    { at: F.sleighIn, id: 'sleighPast' },
    { at: F.out, id: 'lanternOut' },
    { at: F.present, id: 'present' },
    { at: F.gather, id: 'shardsJoin' },
    { at: F.whole, id: 'starWhole' },
    { at: F.midnight, id: 'midnight' },
    // The wind on the mountain again.
    { at: F.mountain, id: 'past' },
    { at: F.sees, id: 'sleighLands' },
    // Written to come to its last note as the camera leaves the table (art/audio/memory.py).
    { at: F.meet, id: 'tuneWhole' },
    { at: F.home, id: 'home' },
  ],
};

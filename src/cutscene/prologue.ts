import type { CutsceneDef } from './timeline';

/**
 * The prologue (docs/ISTORIJA.md "Kat-scenos"), filmed in Santa's study: the Guiding Star goes
 * out, its twelve shards fly into the four globes on the sill, the Grinch's note lies on the
 * desk, Santa's corner stays empty, and Šiaudinukas takes up the lantern and jumps into the
 * first globe. Room coordinates: the window wall is at z ≈ -2.38, the sill top at y = 1.
 */
export type PrologueCue =
  | 'handRise'
  | 'starCrack'
  | 'starShatter'
  | 'shardsIn'
  | 'globeHit'
  | 'note'
  | 'noteAway'
  | 'tick'
  | 'lantern'
  | 'jump';

/** Stage timing, seconds from the start; the stage animates as a function of time. */
export const P = {
  handRise: 5.6,
  handGrab: 8.0,
  crack: 8.3,
  shatter: 9.2,
  handAway: 9.6,
  handGone: 11.2,
  /** Shards hang around the star's place, then fly in four flocks to the globes. */
  shardsFly: 11.8,
  /** When flock i arrives at globe i. */
  globeHits: [14.0, 14.4, 14.8, 15.2] as readonly number[],
  note: 19.2,
  noteAway: 26.4,
  lantern: 34.0,
  jump: 37.0,
  jumpEnd: 37.9,
  end: 38.2,
} as const;

export const PROLOGUE: CutsceneDef<PrologueCue> = {
  id: 'prologue',
  duration: P.end,
  // The fly-in into the first globe continues the last shot.
  fadeOut: false,
  shots: [
    {
      // Out of the window at the star over the workshop roofs.
      at: 0,
      move: 0,
      // Through the upper left pane, above the globes, so no glazing bar crosses the star.
      pose: { position: [-0.47, 2.16, -1.35], target: [-0.25, 2.95, -13.5], fov: 42 },
      drift: { position: [-0.46, 2.17, -1.7], target: [-0.25, 3.0, -13.5], fov: 40 },
      portrait: { position: [-0.49, 2.17, -1.85], target: [-0.25, 3.0, -13.5], fov: 60 },
      portraitDrift: { position: [-0.49, 2.18, -2.0], target: [-0.25, 3.05, -13.5], fov: 58 },
    },
    {
      // Back from the window: the shards come in through the glass into the four globes.
      at: 11.2,
      move: 1.8,
      pose: { position: [0.0, 1.5, 0.25], target: [0, 1.45, -2.2], fov: 44 },
      drift: { position: [0.0, 1.46, -0.15], target: [0, 1.38, -2.2], fov: 44 },
      portrait: { position: [0.0, 1.5, 1.2], target: [0, 1.4, -2.2], fov: 70 },
      portraitDrift: { position: [0.0, 1.46, 0.9], target: [0, 1.36, -2.2], fov: 70 },
    },
    {
      // The Grinch's map and note on the desk.
      at: 17.4,
      move: 1.8,
      pose: { position: [1.05, 1.42, -0.3], target: [1.6, 0.84, -1.0], fov: 40 },
      drift: { position: [1.18, 1.3, -0.5], target: [1.6, 0.84, -1.0], fov: 38 },
      portrait: { position: [1.3, 1.65, -0.35], target: [1.58, 0.84, -1.0], fov: 60 },
      portraitDrift: { position: [1.35, 1.55, -0.45], target: [1.58, 0.84, -1.0], fov: 58 },
    },
    {
      // Santa's corner: the candle, the clock, nobody there.
      at: 27.0,
      move: 1.8,
      pose: { position: [0.55, 1.42, 0.35], target: [1.9, 1.42, -1.5], fov: 46 },
      drift: { position: [0.7, 1.4, 0.1], target: [1.9, 1.44, -1.5], fov: 46 },
      portrait: { position: [1.1, 1.4, 0.9], target: [2.0, 1.35, -1.43], fov: 72 },
      portraitDrift: { position: [1.15, 1.39, 0.7], target: [2.0, 1.36, -1.43], fov: 72 },
    },
    {
      // Šiaudinukas on the sill beside the first globe.
      at: 32.4,
      move: 2.0,
      pose: { position: [-0.3, 1.3, -1.15], target: [-0.6, 1.1, -2.05], fov: 40 },
      drift: { position: [-0.36, 1.27, -1.35], target: [-0.62, 1.1, -2.05], fov: 40 },
      portrait: { position: [-0.45, 1.32, -0.95], target: [-0.6, 1.1, -2.05], fov: 64 },
      portraitDrift: { position: [-0.48, 1.3, -1.12], target: [-0.6, 1.1, -2.05], fov: 64 },
    },
  ],
  lines: [
    { at: 0.8, until: 5.4, key: 'prologue.line1' },
    { at: 9.4, until: 12.2, key: 'prologue.line2' },
    { at: 12.8, until: 17.2, key: 'prologue.line3' },
    { at: 28.0, until: 32.2, key: 'prologue.line4' },
    { at: 33.0, until: 37.6, key: 'prologue.line5' },
  ],
  cues: [
    { at: P.handRise, id: 'handRise' },
    { at: P.crack, id: 'starCrack' },
    { at: P.shatter, id: 'starShatter' },
    { at: P.shardsFly, id: 'shardsIn' },
    ...P.globeHits.map((at) => ({ at, id: 'globeHit' as const })),
    { at: P.note, id: 'note' },
    { at: P.noteAway, id: 'noteAway' },
    { at: 28.6, id: 'tick' },
    { at: 29.6, id: 'tick' },
    { at: 30.6, id: 'tick' },
    { at: P.lantern, id: 'lantern' },
    { at: P.jump, id: 'jump' },
  ],
};

import type { CutsceneDef } from './timeline';

/** Moments of a memory that its sound reacts to (src/audio/menuSound.ts). */
export type MemoryCue =
  | 'wake'
  | 'enter'
  | 'past'
  | 'musicBox'
  | 'present'
  | 'tick'
  // Memory II.
  | 'quill'
  | 'musicBoxAway'
  | 'letterGone'
  | 'drawerOpen'
  | 'drawerShut'
  // Memory III.
  | 'ropes'
  | 'study'
  | 'letterTaken'
  // The finale.
  | 'sleighPast'
  | 'lanternOut'
  | 'shardsJoin'
  | 'starWhole'
  | 'midnight'
  | 'sleighLands'
  | 'tuneWhole'
  | 'home';

export type MemoryDef = CutsceneDef<MemoryCue>;

/**
 * How every memory begins (docs/ISTORIJA.md "Kat-scenos"), in room coordinates: the camera glides
 * from the room shot to the old globe on Santa's desk, the globe wakes, and it goes into the glass.
 */
export const OPENING = {
  /** The camera glides from the room shot to the desk. */
  glide: 2.0,
  wake: 0.9,
  enter: 2.9,
  /** The cut through black into the past. */
  past: 4.4,
} as const;

export const OPENING_SHOTS: MemoryDef['shots'] = [
  {
    // The old globe on the pile of letters.
    at: 0,
    move: 0,
    pose: { position: [1.12, 1.1, -0.2], target: [1.28, 0.9, -0.8], fov: 34 },
    portrait: { position: [1.14, 1.12, -0.12], target: [1.28, 0.9, -0.8], fov: 46 },
  },
  {
    // Into the glass.
    at: OPENING.enter,
    move: OPENING.past - OPENING.enter,
    pose: { position: [1.255, 0.95, -0.61], target: [1.28, 0.915, -0.8], fov: 34 },
    portrait: { position: [1.255, 0.95, -0.61], target: [1.28, 0.915, -0.8], fov: 46 },
  },
];

export const OPENING_CUES: MemoryDef['cues'] = [
  { at: OPENING.wake, id: 'wake' },
  { at: OPENING.enter, id: 'enter' },
  { at: OPENING.past, id: 'past' },
];

/** Where the camera stands in the shots from `from` up to `until`, on any screen. */
export function shotPositions(
  def: CutsceneDef,
  from: number,
  until: number,
): (readonly [number, number, number])[] {
  return def.shots
    .filter((s) => s.at >= from && s.at < until)
    .flatMap((s) => [s.pose, s.drift, s.portrait, s.portraitDrift])
    .flatMap((p) => (p ? [p.position] : []));
}

import type { Rng } from '../core/rng';
import type { PresentColor, EventBus } from '../events/bus';
import type { StringKey } from '../i18n';
import type { Interactable } from '../sim/interact';
import type {
  BridgeSites,
  CaveSites,
  GoalSites,
  LakeSites,
  Point,
  WorldData,
} from '../world/types';

export type GoalKind =
  | 'light'
  | 'deliver'
  | 'sequence'
  | 'break'
  | 'pattern'
  | 'letter'
  | 'repair'
  | 'beacons'
  | 'farLetter'
  | 'ember'
  | 'kucios'
  | 'ornaments';

interface GoalBase {
  id: string;
  kind: GoalKind;
  title: StringKey;
  /** One line of help under the title on the goal list. */
  hint: StringKey;
  compactHint?: StringKey;
  /** Goals whose shard must be collected first; none = active from the start (tutorial). */
  after: readonly string[];
  /** Cheer for the Grinch meter: per step and when solved. */
  cheer: { step: number; solved: number };
}

/** Light every target with the elf's lantern (the tutorial). */
export interface LightGoalDef extends GoalBase {
  kind: 'light';
}

/** Carry each present to the house whose wreath bow has its colour. */
export interface DeliverGoalDef extends GoalBase {
  kind: 'deliver';
  colors: readonly PresentColor[];
}

/** Ring the bells in the order carved on the stone; a wrong bell starts over. */
export interface SequenceGoalDef extends GoalBase {
  kind: 'sequence';
}

/** Break every ice block by sliding into it fast enough (lakes, the tutorial of the ice). */
export interface BreakGoalDef extends GoalBase {
  kind: 'break';
}

/** Skate the Guiding Star: touch its points in drawing order, the pattern closes on the first. */
export interface PatternGoalDef extends GoalBase {
  kind: 'pattern';
}

/** Catch the letter the wind blows over the ice by running into it. */
export interface LetterGoalDef extends GoalBase {
  kind: 'letter';
}

/** Carry the wooden planks from the camp and lay them into the broken bridge's gaps (globe 3). */
export interface RepairGoalDef extends GoalBase {
  kind: 'repair';
}

/** Light the beacons on the summits; their beams meet and drop the shard. */
export interface BeaconsGoalDef extends GoalBase {
  kind: 'beacons';
}

/** Reach the farthest pillar over the fragile bridges and take the letter caught there. */
export interface FarLetterGoalDef extends GoalBase {
  kind: 'farLetter';
}

/** Carry the ember from the old campfire up the mountain and light the big lantern (globe 4). */
export interface EmberGoalDef extends GoalBase {
  kind: 'ember';
}

/** Carry the three Kūčių items to the empty table in the cave. */
export interface KuciosGoalDef extends GoalBase {
  kind: 'kucios';
}

/** Carry the three straw ornaments from the far ledges and hang them on the crooked spruce. */
export interface OrnamentsGoalDef extends GoalBase {
  kind: 'ornaments';
}

export type GoalDef =
  | LightGoalDef
  | DeliverGoalDef
  | SequenceGoalDef
  | BreakGoalDef
  | PatternGoalDef
  | LetterGoalDef
  | RepairGoalDef
  | BeaconsGoalDef
  | FarLetterGoalDef
  | EmberGoalDef
  | KuciosGoalDef
  | OrnamentsGoalDef;

export type GoalStatus = 'locked' | 'active' | 'solved' | 'done';

export interface LightState {
  kind: 'light';
  lit: boolean[];
}

export interface PresentState {
  color: PresentColor;
  x: number;
  z: number;
  state: 'ground' | 'carried' | 'delivered';
  house: number | null;
}

export interface DeliverState {
  kind: 'deliver';
  presents: PresentState[];
  /** Wreath bow colour of each house, by house index. */
  houseColors: PresentColor[];
}

export interface SequenceState {
  kind: 'sequence';
  /** Bell sizes (0 small … 2 large) in the order to ring them, as carved on the stone. */
  order: number[];
  /** Bell size hanging on each post. */
  sizeAtPost: number[];
  /** Bells rung right so far. */
  step: number;
  awake: boolean;
}

export interface BlockState {
  x: number;
  z: number;
  color: PresentColor;
  /** Weak hits so far (0..2), for the cracks. */
  cracks: number;
  broken: boolean;
}

export interface BreakState {
  kind: 'break';
  blocks: BlockState[];
}

export interface PatternState {
  kind: 'pattern';
  centre: Point;
  points: Point[];
  /** Point indices in drawing order; the last is the first again (the pattern closes). */
  order: number[];
  /** Points of `order` touched so far; lines drawn = touched - 1. */
  touched: number;
}

export interface LetterState {
  kind: 'letter';
  x: number;
  z: number;
  /** Where the wind is carrying it, null when it lies still. */
  flight: {
    fromX: number;
    fromZ: number;
    toX: number;
    toZ: number;
    t: number;
    time: number;
  } | null;
  caught: boolean;
}

export interface PlankState {
  x: number;
  z: number;
  /** Where it lay on the camp; a lost or slid plank is back here. */
  home: Point;
  state: 'ground' | 'carried' | 'laid';
  /** Index of the gap it fills once laid, else -1. */
  gap: number;
}

export interface RepairState {
  kind: 'repair';
  planks: PlankState[];
  /** Gaps filled so far, from the camp's side. */
  laid: number;
}

export interface BeaconsState {
  kind: 'beacons';
  beacons: { x: number; z: number; lit: boolean }[];
  /** Where the beams meet (the shard comes down there). */
  meet: Point;
}

export interface FarLetterState {
  kind: 'farLetter';
  x: number;
  z: number;
  /** A shake's gust carrying it to another pillar, null when it is caught on one. */
  flight: {
    fromX: number;
    fromZ: number;
    toX: number;
    toZ: number;
    t: number;
    time: number;
  } | null;
  taken: boolean;
}

export interface EmberState {
  kind: 'ember';
  /** Glowing where a new one can be taken, in the elf's hands, or burning in the lantern. */
  ember: 'fire' | 'carried' | 'lit';
  /** Torches up the mountain the carried ember has lit (in climbing order, any of them). */
  torches: boolean[];
}

/** The Kūčių items, in table order: a bowl of kūčiukai, a candle, hay for under the cloth. */
export type KuciosItem = 'bowl' | 'candle' | 'hay';

/** Something the elf carries to one place in the cave (a Kūčių item, a straw ornament). */
export interface CarryState {
  x: number;
  z: number;
  /** Where it lay at the start: a carried one lost in a fall is back here. */
  home: Point;
  state: 'ground' | 'carried' | 'placed';
}

export interface KuciosState {
  kind: 'kucios';
  items: (CarryState & { item: KuciosItem })[];
  /** Items on the table so far. */
  placed: number;
}

export interface OrnamentsState {
  kind: 'ornaments';
  straws: CarryState[];
  /** Ornaments on the spruce so far. */
  placed: number;
}

export type GoalState =
  | LightState
  | DeliverState
  | SequenceState
  | BreakState
  | PatternState
  | LetterState
  | RepairState
  | BeaconsState
  | FarLetterState
  | EmberState
  | KuciosState
  | OrnamentsState;

export interface ShardSpawn extends Point {
  /** Where it flies from (star, chimney, reindeer), for the view. */
  fromX: number;
  fromY: number;
  fromZ: number;
}

export interface GoalItem extends Interactable {
  /** He has two hands, one thing: off while the elf carries anything, a rule's thing included. */
  needsHands?: boolean;
}

/** What a goal kind sees; interactables registered here are only usable while it is active. */
export interface GoalContext {
  readonly def: GoalDef;
  readonly world: WorldData;
  /** Forest goal sites (null in the lakes). */
  readonly sites: GoalSites | null;
  /** Lakes goal sites (null in the forest). */
  readonly lakes: LakeSites | null;
  /** Bridges goal sites (null elsewhere). */
  readonly bridges: BridgeSites | null;
  /** Cave goal sites (null elsewhere). */
  readonly cave: CaveSites | null;
  readonly rng: Rng;
  readonly events: EventBus;
  readonly player: { readonly x: number; readonly y: number; readonly z: number };
  isActive(): boolean;
  interact(item: GoalItem): void;
  progress(n: number, total: number): void;
  cheer(amount: number): void;
  solve(shard: ShardSpawn): void;
}

export interface GoalRuntime {
  readonly state: GoalState;
  progress(): { n: number; total: number };
  /** Runs every tick after the elf moved (goals that react to where he is). */
  update?(): void;
  /** What the elf carries for this goal (an index), null when nothing. */
  carried?(): number | null;
}

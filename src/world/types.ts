import type { PresentColor } from '../events/bus';
import type { TileGrid } from './grid';
import type { HeightMap } from './height';

export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

/** A snowy rock outcrop ("uola"); its footprint is also an obstacle. */
export interface Rock {
  x: number;
  z: number;
  r: number;
  /** Height of the overhang in metres. */
  h: number;
  rotY: number;
}

export interface Point {
  x: number;
  z: number;
}

export interface House extends Point {
  rotY: number;
  /** Kit model: 0 = log cabin, 1 = plaster, 2 = tall. */
  variant: number;
  /** Where the elf stands to knock: in front of the door. */
  door: Point;
}

export type FirVariant = 0 | 1 | 2;

export interface TreeSpawn extends Point {
  variant: FirVariant;
  scale: number;
  rotY: number;
}

export type PropKind =
  'fence' | 'stump' | 'logs' | 'snowman' | 'sled' | 'hay' | 'boulder' | 'reeds' | 'boat';

export interface PropSpawn extends Point {
  kind: PropKind;
  rotY: number;
  scale: number;
}

export interface Facing extends Point {
  rotY: number;
}

/** Hand-authored goal sites the generator places (src/world/templates.ts). */
export interface GoalSites {
  /** Street lamps around the plaza (tutorial goal). */
  lamps: Point[];
  /** Where the three presents lie at the start. */
  presents: Point[];
  /** Reachable spots a shake may tumble presents to. */
  presentSpots: Point[];
  /** Bell posts, small to large; the bell hangs in front of the post (+z local). */
  bells: Facing[];
  /** The stone with the bell order carved on it. */
  bellStone: Facing;
  /** The reindeer pen: centre, gate direction (rotY) and fence radius. */
  pen: Facing & { radius: number };
  reindeer: Facing;
  /** Frozen pond (cosmetic ice), if one fitted. */
  pond: (Point & { r: number }) | null;
  /** The glade before the lone house behind the forest (trukdis #15). */
  glade: Glade;
}

/**
 * One house stands behind a wall of forest with a single way in; before that way lies an open
 * glade. The generator only keeps the places free: trukdis #15 shuts the way and puts its four
 * spruces there, and without it the way is simply open.
 */
export interface Glade extends Facing {
  /** Index of the lone house in `WorldData.houses`. */
  house: number;
  /** Footprints that together close the way in, wall to wall; its middle is (x, z). */
  barrier: Obstacle[];
  /** Where the four spruces stand, left to right seen from the plaza. */
  trees: Obstacle[];
  /** The middle of the open ground between them. */
  centre: Point;
}

/** A frozen lake of the second globe; its tiles are slippery ice. */
export interface Lake extends Point {
  /** Mean radius, metres (the shore wobbles around it). */
  r: number;
  /** Tile indices of its ice. */
  tiles: number[];
}

/** An ice block with a present frozen inside; a hard enough hit breaks it. */
export interface IceBlock extends Point {
  r: number;
  color: PresentColor;
  /** Index of its lake in `LakeSites.lakes`. */
  lake: number;
}

/** Goal sites of the lakes globe (docs/ISTORIJA.md, Užšalę ežerai). */
export interface LakeSites {
  /** The big lake first, then the two small ones. */
  lakes: Lake[];
  /** Three ice blocks, in the small lakes; each is also in `WorldData.obstacles`. */
  blocks: IceBlock[];
  /** Where a shake may slide a block to: deep enough in its lake, with a run-up. */
  blockSpots: (Point & { lake: number })[];
  /** The Guiding Star pattern on the big lake: its centre, radius and five points. */
  star: Point & { r: number; points: Point[] };
  /** Ice tiles of the big lake the wind may blow the letter to (clear of the shore). */
  letterTiles: number[];
  letter: Point;
  /** The lean-to on the shore where the elf starts, and its campfire. */
  shelter: Facing;
  fire: Point;
}

/** A rock pillar of the bridges globe: a rectangle of tiles, maybe with a raised top tier. */
export interface Pillar {
  /** Tile rectangle, inclusive. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Level of the tier its bridge arrives on, and of its top (one more when it has a ramp). */
  level: number;
  top: number;
  /** Centre of a tile with solid ground all around: shards land here, the letter may too. */
  safe: Point;
  /** The pillar its bridge comes from (-1 for the camp) and bridges from the camp to here. */
  parent: number;
  depth: number;
  /** The ramp tile up to the top tier, or -1. */
  ramp: number;
}

/** A rope-and-ice bridge between two pillars, one tile wide, along x or z. */
export interface Bridge {
  from: number;
  to: number;
  /** Bridge tiles from the `from` pillar to the `to` pillar. */
  tiles: number[];
  /** Unit step from `from` to `to`. */
  dirX: number;
  dirZ: number;
  level: number;
  /** Fragile ice planks (src/sim/fragile.ts): they crack under an elf who stops on them. */
  fragile: boolean;
}

/** Goal sites of the bridges globe (docs/ISTORIJA.md, Griūvantys ledo tiltai). */
export interface BridgeSites {
  /** The camp first (index 0), then the pillar across the broken bridge (1), then the rest. */
  pillars: Pillar[];
  /** The broken bridge first (index 0, its gaps are not floor yet). */
  bridges: Bridge[];
  /** Gap tiles of the broken bridge in the order the planks fill them (from the camp). */
  gaps: number[];
  /** Where the three wooden planks lie on the camp. */
  planks: Point[];
  /** The campfire on the camp, beside the spawn. */
  fire: Point;
  /** Beacons on the three summit pillars (each also an obstacle). */
  beacons: Point[];
  beaconPillars: number[];
  /** Where the shard lands once the bridge is mended: across it, on pillar 1. */
  bridgeShard: Point;
  /** Where the beacons' beams meet and their shard lands. */
  beamShard: Point;
  /** The letter caught on the farthest pillar, and where a shake may blow it. */
  letter: Point;
  letterPillar: number;
  letterSpots: Point[];
}

/**
 * A place where something hangs over walkable ground (globe 4): the lip of a terrace above a
 * ledge, or the cave ceiling. Rules hang icicles here (trukdis #2).
 */
export interface Overhang extends Point {
  /** Height of the lip (metres, world y) the thing hangs from. */
  y: number;
  /** Height of the ground under it. */
  ground: number;
  /** Unit vector away from the rock (a push from here goes this way). */
  nx: number;
  nz: number;
}

/** Goal sites of the cave globe (docs/ISTORIJA.md, Grinčo ola). */
export interface CaveSites {
  /** The summit the ledge winds round; the hall is carved into the rock under it. */
  summit: Point;
  /** The ramp tiles up the ledge, from the foot (ramp k climbs from level k to k + 1). */
  ramps: number[];
  /** The old campfire at the foot (where the ember glows). */
  fire: Point;
  /** The big unlit lantern at the cave mouth (an obstacle). */
  lantern: Point;
  /** Torches on the cliff along the way up, in climbing order (facing out from the rock). */
  torches: Facing[];
  /** Tiles of the icicle curtain closing the mouth (in `WorldData.laterFloor`). */
  curtain: number[];
  /** First tile outside the mouth, on the top ring, and the unit way into the cave. */
  mouth: Point;
  inX: number;
  inZ: number;
  /** Walkable tiles inside the cave (the corridor and the curtain included). */
  interior: number[];
  /** Floor height of the cave, its vault above that floor and the hall's radius (metres). */
  floor: number;
  ceiling: number;
  hallRadius: number;
  /** The empty Kūčių table (an obstacle), facing the mouth, and the seat behind it. */
  table: Facing;
  seat: Point;
  /** The crooked little spruce (an obstacle). */
  spruce: Point;
  /** Where the three Kūčių items lie on the terraces, and where a shake may slide one to. */
  items: Point[];
  itemSpots: Point[];
  /** Where the three straw ornaments lie on distant ledges, and cave floor spots one falls to. */
  straws: Point[];
  strawFloor: Point[];
  /** Where a snow slab may slide down and block the way for a moment (ramp feet). */
  slabSpots: Point[];
  /** The Grinch's eyes glow here, deep in the cave's back wall (view only). */
  eyes: Point;
  /** Shortest walk from the spawn to the cave, tile indices (snow mounds, footprints). */
  path: number[];
  /** Where each goal's shard comes down: the lantern's, the table's, the spruce's. */
  shards: { lantern: Point; table: Point; spruce: Point };
}

/**
 * A narrow way a rule may close (trukdis #5 puts its gate here): a bridge entrance, a ramp, a
 * door or a goal site. `guards` are the goals whose targets lie only behind it.
 */
export interface Chokepoint extends Point {
  kind: 'bridge' | 'ramp' | 'door' | 'site' | 'mouth';
  tile: number;
  /** Unit direction of the way through. */
  dirX: number;
  dirZ: number;
  guards: readonly string[];
}

export type WorldTheme = 'forest' | 'lakes' | 'bridges' | 'cave';

export interface WorldData {
  seed: number;
  /** Which globe's generator made it. */
  theme: WorldTheme;
  grid: TileGrid;
  /** Terrace level per tile index (0 = the walkable floor; higher levels are wooded plateaus). */
  levels: Uint8Array;
  spawn: Point;
  /** The big Christmas tree on the plaza (forest only). */
  tree: Point | null;
  houses: House[];
  rocks: Rock[];
  obstacles: Obstacle[];
  /** Tiles that rules must never cover or block (spawn, doorsteps, goal sites). */
  protectedTiles: ReadonlySet<number>;
  trees: TreeSpawn[];
  props: PropSpawn[];
  /** Goal sites; null in the plain flat world used by older tests. */
  sites: GoalSites | null;
  /** Goal sites of the lakes globe; null elsewhere. */
  lakes: LakeSites | null;
  /** Goal sites of the bridges globe; null elsewhere. */
  bridges: BridgeSites | null;
  /** Goal sites of the cave globe; null elsewhere. */
  cave: CaveSites | null;
  /** Lips over walkable ground icicles may hang from (globe 4); empty elsewhere. */
  overhangs: readonly Overhang[];
  /** Narrow ways rules may close (bridge entrances, ramps, doors, goal sites). */
  chokepoints: readonly Chokepoint[];
  /** Tiles that goals turn into floor later (the broken bridge's gaps): not walkable yet. */
  laterFloor: readonly number[];
  /** Walkable terraces, ramps and the abyss (globe 3); null = the flat floor of the older globes. */
  heights: HeightMap | null;
  /** True when every seed failed validation and the hand-made layout is used. */
  fallback: boolean;
}

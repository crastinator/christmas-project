import { createRng, type Rng } from '../core/rng';
import { canReach, passableMask, reachable } from '../nav/reach';
import { TileFlag, TileGrid } from './grid';
import { dropSide, emptyHeightMap, heightStep, setFlat, setRamp, type HeightMap } from './height';
import { firstValid, GenError } from './shared';
import type {
  CaveSites,
  Chokepoint,
  Facing,
  Obstacle,
  Overhang,
  Point,
  PropSpawn,
  WorldData,
} from './types';

/** The last globe is as big as the bridges (PLAN §2). */
export const CAVE_RADIUS = 15;

/** Hand-tuned sizes of the cave globe (the Ice Mountain). */
export const CAVE = {
  /** Metres per ramp: each ramp up the ledge climbs one level. */
  step: 1,
  /** Depth of the abyss below the foot, metres. */
  abyss: 8,
  /** Tile centres farther than this from the middle are the icy slopes along the glass. */
  rim: 12.8,
  /** Radius of the ledge's middle where the path starts, and how much it loses per turn. */
  outer: 11.3,
  pitch: 2.55,
  /** Ramps up the ledge (one per quarter turn): the cave mouth is this many levels up. */
  ramps: 8,
  /** Progress (turns) from the start of the ledge to the first ramp. */
  firstRamp: { min: 0.13, max: 0.2 },
  /** The Grinch's hall inside the summit: its radius and the height of its vault over the floor. */
  hall: 3.35,
  ceiling: 3.4,
  /** How far past the mouth the ledge goes on (turns), room for the lantern. */
  landing: 0.07,
  fireRadius: 0.35,
  lanternRadius: 0.32,
  tableRadius: 0.55,
  seatRadius: 0.25,
  spruceRadius: 0.35,
  /** How close the elf must get to use something (validation; goals use REACH 1.35). */
  reach: 1.2,
  crevasses: { min: 1, max: 2 },
  icePatches: { min: 3, max: 5 },
  /** Rock lips over the ledge (icicles of #2 hang from them), their height over it. */
  ledgeOverhangs: 8,
  lipHeight: 2.1,
  ceilingOverhangs: 4,
  itemSpots: 6,
  /** Torches on the cliff along the way up: lit by the carried ember, they keep a new one. */
  torches: 3,
} as const;

/** Seed of the hand-made layout used when every seed fails validation. */
const FALLBACK_SEED = 0xca7e;
const GOALS = ['lantern', 'table', 'spruce'] as const;
const TURN = Math.PI * 2;

type Dir = readonly [number, number];
const DIRS: readonly Dir[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const enum Kind {
  /** Snow slopes along the glass. */
  Rim,
  /** The mountain's foot below the ledge's start (out of reach). */
  Foot,
  /** The ledge winding up the mountain. */
  Ledge,
  /** The summit's rock above the last turn of the ledge. */
  Peak,
  Hall,
  Curtain,
}

interface Ramp {
  tile: number;
  dir: Dir;
  level: number;
  /** Progress (turns) along the ledge. */
  s: number;
}

interface Draft {
  seed: number;
  grid: TileGrid;
  levels: Uint8Array;
  heights: HeightMap;
  kind: Uint8Array;
  /** Progress (turns from the start) of each ledge tile, -1 elsewhere. */
  prog: Float32Array;
  sx: number;
  sz: number;
  summit: Point;
  /** +1 or -1: which way round the ledge climbs (radians per turn). */
  sense: number;
  start: number;
  /** Progress (turns) of the first quarter line: the first ramp. */
  q0: number;
  /** Which side of the table the spruce stands (+1 / -1 along `lat`). */
  side: number;
  /** Progress of the cave's corridor, and of the ledge's end. */
  mouthS: number;
  endS: number;
  /** Out of the cave (towards the mouth), and across it. */
  m: Dir;
  lat: Dir;
  floor: number;
  spawn: Point;
  fire: Point;
  lantern: Point;
  mouth: number;
  curtain: number[];
  interior: number[];
  ramps: Ramp[];
  crevasse: Set<number>;
  obstacles: Obstacle[];
  props: PropSpawn[];
  table: Facing;
  seat: Point;
  spruce: Point;
  eyes: Point;
  items: Point[];
  itemSpots: Point[];
  straws: Point[];
  strawFloor: Point[];
  slabSpots: Point[];
  torches: Facing[];
  overhangs: Overhang[];
  path: number[];
}

/**
 * Seed -> the cave globe („Grinčo ola“, docs/ISTORIJA.md): the Ice Mountain, a tall peak with one
 * ledge winding round it twice, from the old campfire at its foot up to the cave mouth under the
 * summit. Every quarter turn a narrow ramp climbs a level; beside it the ledge steps up a rock
 * ledge the elf can hop down but not climb. The turns are stacked: between them a cliff of four
 * levels. The cave is a wide hall carved into the summit: an empty Kūčių table and a crooked
 * spruce, an icicle curtain over its mouth until the big lantern is lit. Crevasses break the
 * ledge's outer edge (thin ice over one, never the only way), patches of slippery ice lie about.
 * Never throws: failed seeds retry with seed + 1, then a fixed layout is used.
 */
export function generateCave(opts: { seed: number }): WorldData {
  const generated = firstValid(opts.seed, 'Cave', (seed) => {
    const world = finish(build(seed), opts.seed, false);
    return validateCave(world) ? world : null;
  });
  return generated ?? fixedCave(opts.seed);
}

/** The fixed layout: one known-good seed; `cave.test.ts` checks it always validates. */
export function fixedCave(seed: number): WorldData {
  return finish(build(FALLBACK_SEED), seed, true);
}

function build(seed: number): Draft {
  const rng = createRng(seed).fork('cave');
  const grid = new TileGrid(CAVE_RADIUS);
  const n = grid.flags.length;
  const d: Draft = {
    seed,
    grid,
    levels: new Uint8Array(n),
    heights: emptyHeightMap(n, CAVE.step, CAVE.abyss),
    kind: new Uint8Array(n),
    prog: new Float32Array(n).fill(-1),
    sx: 0,
    sz: 0,
    summit: { x: 0, z: 0 },
    sense: 1,
    start: 0,
    q0: 0,
    side: 1,
    mouthS: 0,
    endS: 0,
    m: [1, 0],
    lat: [0, 1],
    floor: CAVE.ramps * CAVE.step,
    spawn: { x: 0, z: 0 },
    fire: { x: 0, z: 0 },
    lantern: { x: 0, z: 0 },
    mouth: -1,
    curtain: [],
    interior: [],
    ramps: [],
    crevasse: new Set(),
    obstacles: [],
    props: [],
    table: { x: 0, z: 0, rotY: 0 },
    seat: { x: 0, z: 0 },
    spruce: { x: 0, z: 0 },
    eyes: { x: 0, z: 0 },
    items: [],
    itemSpots: [],
    straws: [],
    strawFloor: [],
    slabSpots: [],
    torches: [],
    overhangs: [],
    path: [],
  };
  placeSummit(d);
  const angles = rng.fork('angles');
  d.sense = angles.chance(0.5) ? 1 : -1;
  // The start is a little before a quarter line, so the first ramp comes soon after the camp.
  const quarter = angles.int(0, 3) * (Math.PI / 2);
  d.q0 = angles.range(CAVE.firstRamp.min, CAVE.firstRamp.max);
  d.start = quarter - d.sense * d.q0 * TURN;
  ledge(d);
  ramps(d);
  carveHall(d);
  placeCamp(d);
  placeLantern(d, rng.fork('lantern'));
  markDrops(d);
  cutCrevasses(d, rng.fork('crevasses'));
  layIce(d, rng.fork('ice'));
  findPath(d);
  placeHall(d, rng.fork('hall'));
  placeThings(d, rng.fork('things'));
  placeTorches(d);
  placeOverhangs(d, rng.fork('overhangs'));
  return d;
}

// --------------------------------------------------------------------------- layout

function centre(grid: TileGrid, i: number): Point {
  const p = grid.pos(i);
  return grid.tileCenter(p.x, p.z);
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function fromSummit(d: Draft, p: Point): number {
  return dist(p, d.summit);
}

/** Fraction of a turn from the ledge's start round to the point's angle, in the climbing sense. */
function turnOf(d: Draft, p: Point): number {
  const a = Math.atan2(p.z - d.summit.z, p.x - d.summit.x);
  const t = (d.sense * (a - d.start)) / TURN;
  return t - Math.floor(t);
}

/** Radius of the ledge's middle at progress `s` (turns). */
function ledgeRadius(s: number): number {
  return CAVE.outer - CAVE.pitch * s;
}

/** The point on the middle of the ledge at progress `s`, pushed `out` metres outwards. */
function onLedge(d: Draft, s: number, out = 0): Point {
  const a = d.start + d.sense * s * TURN;
  const r = ledgeRadius(s) + out;
  return { x: d.summit.x + Math.cos(a) * r, z: d.summit.z + Math.sin(a) * r };
}

function at(d: Draft, x: number, z: number): number {
  return d.grid.inGlobe(x, z) ? d.grid.idx(x, z) : -1;
}

function step(d: Draft, i: number, dir: Dir, k = 1): number {
  const p = d.grid.pos(i);
  return at(d, p.x + dir[0] * k, p.z + dir[1] * k);
}

/** The summit stands in the middle of the globe: the mountain fills it. */
function placeSummit(d: Draft): void {
  d.sx = d.grid.radius;
  d.sz = d.grid.radius;
  d.summit = d.grid.tileCenter(d.sx, d.sz);
}

function isFloor(d: Draft, i: number): boolean {
  return (
    i >= 0 &&
    d.grid.has(i, TileFlag.Walkable) &&
    !d.grid.has(i, TileFlag.Chasm) &&
    d.kind[i] !== Kind.Curtain
  );
}

function isLedge(d: Draft, i: number): boolean {
  return i >= 0 && d.kind[i] === Kind.Ledge && isFloor(d, i);
}

function block(d: Draft, i: number, kind: Kind, y: number): void {
  d.kind[i] = kind;
  d.prog[i] = -1;
  d.grid.setFlag(i, TileFlag.Walkable, false);
  d.grid.setFlag(i, TileFlag.Blocked, true);
  setFlat(d.heights, i, y);
}

/**
 * Every tile: on the ledge at progress s (a spiral, `pitch` wide, so its turns touch), on the
 * foot outside its first turn, the summit's rock inside its last, or the slopes along the glass.
 * The mouth is a quarter line one quarter past the last ramp.
 */
function ledge(d: Draft): void {
  const { grid } = d;
  // Quarter lines are where the tangent runs along a grid axis: ramps and the corridor go there.
  d.mouthS = d.q0 + CAVE.ramps * 0.25;
  d.endS = d.mouthS + CAVE.landing;
  for (const i of grid.indices()) {
    const c = centre(grid, i);
    const r = fromSummit(d, c);
    if (Math.hypot(c.x, c.z) > CAVE.rim) {
      block(d, i, Kind.Rim, -0.6);
      continue;
    }
    const t = turnOf(d, c);
    const turn = Math.round((CAVE.outer - r) / CAVE.pitch - t);
    const s = turn + t;
    if (s < 0) {
      block(d, i, Kind.Foot, -1.2);
      continue;
    }
    if (s > d.endS) {
      block(d, i, Kind.Peak, peakTop(d, r));
      continue;
    }
    d.kind[i] = Kind.Ledge;
    d.prog[i] = s;
    grid.setFlag(i, TileFlag.Walkable, true);
  }
}

/** Height of the summit's rock at a distance from it: steep, highest over the hall. */
function peakTop(d: Draft, r: number): number {
  const top = d.floor + CAVE.ceiling + 1.2;
  return top + Math.min(3.2, Math.max(0, 6.5 - r) * 0.8);
}

/**
 * Levels along the ledge: one ramp tile on each quarter line, in the middle of the ledge, rising
 * the way up; the rest of the ledge on that line is already a level higher (a rock step).
 */
function ramps(d: Draft): void {
  const { grid } = d;
  const lines: { s: number; tiles: number[]; dir: Dir }[] = [];
  for (let k = 0; k < CAVE.ramps; k++) {
    const s = d.q0 + k * 0.25;
    const tiles = [...grid.indices((i) => d.kind[i] === Kind.Ledge && onLine(d, i, s))];
    if (tiles.length < 2) throw new GenError('ledge too narrow for a ramp');
    const p = onLedge(d, s);
    const a = Math.atan2(p.z - d.summit.z, p.x - d.summit.x);
    const dir: Dir = [Math.round(-Math.sin(a) * d.sense), Math.round(Math.cos(a) * d.sense)];
    lines.push({ s, tiles, dir });
  }
  for (const i of grid.indices((j) => d.kind[j] === Kind.Ledge)) {
    const s = d.prog[i] ?? 0;
    // A ramp's whole quarter line counts as past it; its ramp tile is set below.
    const level = lines.filter((l) => l.s < s + 1e-4).length;
    d.levels[i] = level;
    setFlat(d.heights, i, level * CAVE.step);
  }
  for (const [k, line] of lines.entries()) {
    const sorted = [...line.tiles].sort(
      (a, b) => fromSummit(d, centre(grid, a)) - fromSummit(d, centre(grid, b)),
    );
    // The middle of the ledge (the inner of the two middle tiles when it is even).
    const tile = sorted[Math.floor((sorted.length - 1) / 2)] as number;
    d.levels[tile] = k;
    setRamp(d.heights, tile, k * CAVE.step, CAVE.step, line.dir[0], line.dir[1]);
    d.ramps.push({ tile, dir: line.dir, level: k, s: line.s });
    const below = step(d, tile, line.dir, -1);
    const above = step(d, tile, line.dir, 1);
    if (!isLedge(d, below) || !isLedge(d, above)) throw new GenError('ramp off the ledge');
    if (d.levels[below] !== k || d.levels[above] !== k + 1) throw new GenError('ramp misfits');
  }
}

/** Whether a ledge tile lies on the quarter line at progress `s` (row or column of the summit). */
function onLine(d: Draft, i: number, s: number): boolean {
  const p = d.grid.pos(i);
  const ps = d.prog[i] ?? -1;
  if (Math.abs(ps - s) > 0.12) return false;
  const q = onLedge(d, s);
  const dx = q.x - d.summit.x;
  const dz = q.z - d.summit.z;
  // Along x from the summit: its row; along z: its column; on the side the line points to.
  if (Math.abs(dx) > Math.abs(dz)) return p.z === d.sz && Math.sign(p.x - d.sx) === Math.sign(dx);
  return p.x === d.sx && Math.sign(p.z - d.sz) === Math.sign(dz);
}

/**
 * The Grinch's hall: a round room in the summit's rock, one tile of rock at least between it and
 * the ledge, and a corridor along the mouth's quarter line out to the ledge; its last tile is the
 * icicle curtain.
 */
function carveHall(d: Draft): void {
  const { grid } = d;
  const p = onLedge(d, d.mouthS);
  const out = { x: p.x - d.summit.x, z: p.z - d.summit.z };
  d.m = Math.abs(out.x) > Math.abs(out.z) ? [Math.sign(out.x), 0] : [0, Math.sign(out.z)];
  d.lat = [-d.m[1], d.m[0]];
  const nearLedge = (i: number): boolean => {
    const q = grid.pos(i);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (d.kind[at(d, q.x + dx, q.z + dz)] === Kind.Ledge) return true;
      }
    }
    return false;
  };
  const room = grid.indices(
    (i) => fromSummit(d, centre(grid, i)) < CAVE.hall && d.kind[i] === Kind.Peak && !nearLedge(i),
  );
  if (room.length < 24) throw new GenError('hall too small');
  const open = (i: number, kind: Kind): void => {
    d.kind[i] = kind;
    d.levels[i] = CAVE.ramps;
    grid.setFlag(i, TileFlag.Blocked, false);
    grid.setFlag(i, TileFlag.Walkable, kind !== Kind.Curtain);
    setFlat(d.heights, i, d.floor);
  };
  for (const i of room) {
    open(i, Kind.Hall);
    d.interior.push(i);
  }
  // Out from the summit along the line to the first ledge tile: the corridor, then the curtain.
  const corridor: number[] = [];
  for (let k = 1; k < CAVE_RADIUS; k++) {
    const i = at(d, d.sx + d.m[0] * k, d.sz + d.m[1] * k);
    if (i < 0) throw new GenError('corridor leaves the globe');
    if (d.kind[i] === Kind.Hall) continue;
    if (d.kind[i] === Kind.Ledge) {
      d.mouth = i;
      break;
    }
    corridor.push(i);
  }
  const last = corridor.pop();
  if (last === undefined || d.mouth < 0) throw new GenError('no corridor');
  if (d.levels[d.mouth] !== CAVE.ramps) throw new GenError('mouth off the top');
  for (const i of corridor) {
    open(i, Kind.Hall);
    d.interior.push(i);
  }
  open(last, Kind.Curtain);
  d.curtain = [last];
  d.interior.push(last);
  // Only the corridor and the curtain may touch the ledge, and only on the mouth's line.
  for (const i of d.interior) {
    if (i === last) continue;
    const q = grid.pos(i);
    for (const [dx, dz] of DIRS) {
      if (d.kind[at(d, q.x + dx, q.z + dz)] === Kind.Ledge) throw new GenError('hall breaks out');
    }
  }
}

/**
 * The camp at the ledge's start: the spawn with solid ground all round (the foot behind the start
 * widens into a little plateau where the ledge is narrow), the campfire beside it.
 */
function placeCamp(d: Draft): void {
  const { grid } = d;
  const usable = (j: number): boolean => {
    if (j < 0) return false;
    if (isLedge(d, j)) return d.levels[j] === 0;
    return d.kind[j] === Kind.Foot && Math.hypot(centre(grid, j).x, centre(grid, j).z) < CAVE.rim;
  };
  const around = (i: number): number[] => {
    const p = grid.pos(i);
    const out: number[] = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) out.push(at(d, p.x + dx, p.z + dz));
    }
    return out;
  };
  const spawn = grid
    .indices((i) => isLedge(d, i) && d.levels[i] === 0 && (d.prog[i] ?? 1) < d.q0 - 0.03)
    .filter((i) => around(i).every(usable))
    .map((i) => ({ i, c: centre(grid, i), s: d.prog[i] ?? 0 }))
    .sort((a, b) => a.s - b.s || a.i - b.i)[0];
  if (!spawn) throw new GenError('no room for the camp');
  for (const j of around(spawn.i)) {
    if (d.kind[j] !== Kind.Foot) continue;
    d.kind[j] = Kind.Ledge;
    d.prog[j] = 0;
    d.levels[j] = 0;
    grid.setFlag(j, TileFlag.Blocked, false);
    grid.setFlag(j, TileFlag.Walkable, true);
    setFlat(d.heights, j, 0);
  }
  d.spawn = spawn.c;
  // The fire beside the spawn, on the side away from the way up.
  const ahead = onLedge(d, d.q0);
  const fire = around(spawn.i)
    .filter((i) => i !== spawn.i && isLedge(d, i))
    .map((i) => ({ i, c: centre(grid, i) }))
    .sort((a, b) => dist(b.c, ahead) - dist(a.c, ahead) || a.i - b.i)[0];
  if (!fire) throw new GenError('no room for the fire');
  d.fire = fire.c;
  d.obstacles.push({ ...d.fire, r: CAVE.fireRadius });
  const away = Math.atan2(d.fire.z - d.spawn.z, d.fire.x - d.spawn.x);
  d.props.push({
    kind: 'logs',
    x: d.fire.x + Math.cos(away + d.sense * 1.4) * 0.6,
    z: d.fire.z + Math.sin(away + d.sense * 1.4) * 0.6,
    rotY: away,
    scale: 0.7,
  });
}

/** Tiles of the way on and off each ramp: two beyond either end. */
function rampEnds(d: Draft): Set<number> {
  const out = new Set<number>();
  for (const r of d.ramps) {
    out.add(r.tile);
    for (const k of [-2, -1, 1, 2]) {
      const j = step(d, r.tile, r.dir, k);
      if (j >= 0) out.add(j);
    }
  }
  return out;
}

/** The big lantern beside the mouth on the top landing, against the summit's rock. */
function placeLantern(d: Draft, rng: Rng): void {
  const { grid } = d;
  const ends = rampEnds(d);
  const sides = rng.chance(0.5) ? [1, -1] : [-1, 1];
  for (const side of sides) {
    const i = step(d, d.mouth, d.lat, side);
    if (!isLedge(d, i) || d.levels[i] !== CAVE.ramps || ends.has(i)) continue;
    const c = centre(grid, i);
    d.lantern = { x: c.x - d.m[0] * 0.2, z: c.z - d.m[1] * 0.2 };
    d.obstacles.push({ ...d.lantern, r: CAVE.lanternRadius });
    return;
  }
  throw new GenError('no room for the lantern');
}

/**
 * The rock steps beside each ramp: the elf may hop down them (one way), which never opens a way
 * he could not walk anyway.
 */
function markDrops(d: Draft): void {
  const ramps = new Set(d.ramps.map((r) => r.tile));
  for (const r of d.ramps) {
    for (const i of d.grid.indices((j) => isLedge(d, j) && d.levels[j] === r.level + 1)) {
      const below = step(d, i, r.dir, -1);
      if (!isLedge(d, below) || d.levels[below] !== r.level || ramps.has(below)) continue;
      if (Math.abs((d.prog[i] ?? 0) - r.s) > 0.12) continue;
      d.heights.drops[i] = (d.heights.drops[i] ?? 0) | dropSide(-r.dir[0], -r.dir[1]);
    }
  }
}

/** Whether a tile has a hole (the abyss or thin ice) within `ring` tiles. */
function nearChasm(d: Draft, i: number, ring = 1): boolean {
  const { grid } = d;
  const p = grid.pos(i);
  for (let dz = -ring; dz <= ring; dz++) {
    for (let dx = -ring; dx <= ring; dx++) {
      const j = at(d, p.x + dx, p.z + dz);
      if (j < 0) continue;
      if (grid.has(j, TileFlag.Chasm) || grid.has(j, TileFlag.Fragile)) return true;
    }
  }
  return false;
}

/**
 * Crevasses in the outer edge of the ledge's first turn: a hole at the cliff's edge and thin ice
 * over the crack beside it. The inner side of the ledge stays solid: never the only way.
 */
function cutCrevasses(d: Draft, rng: Rng): void {
  const { grid } = d;
  const ends = rampEnds(d);
  const want = rng.int(CAVE.crevasses.min, CAVE.crevasses.max);
  let made = 0;
  for (let n = 0; n < 40 && made < want; n++) {
    const s = rng.range(0.25, 1.6);
    if (d.ramps.some((r) => Math.abs(r.s - s) < 0.07)) continue;
    // The outermost tile of the ledge there: the crack opens at the cliff's edge.
    const turn = Math.floor(s);
    const hole =
      grid
        .indices((i) => isLedge(d, i) && Math.abs((d.prog[i] ?? 0) - s) < 0.025)
        .filter((i) => Math.floor(d.prog[i] ?? 0) === turn)
        .sort((a, b) => fromSummit(d, centre(grid, b)) - fromSummit(d, centre(grid, a)))[0] ?? -1;
    if (!isLedge(d, hole) || ends.has(hole) || d.crevasse.has(hole)) continue;
    // The crack runs inwards from the hole: thin ice on the next tile in.
    const inward = (i: number): number => {
      const c = centre(grid, i);
      const dx = d.summit.x - c.x;
      const dz = d.summit.z - c.z;
      const dir: Dir = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
      return step(d, i, dir);
    };
    const ice = inward(hole);
    const solid = inward(ice);
    if (!isLedge(d, ice) || !isLedge(d, solid) || ends.has(ice)) continue;
    if (d.levels[ice] !== d.levels[hole] || d.levels[solid] !== d.levels[hole]) continue;
    if (nearChasm(d, hole, 2) || dist(centre(grid, hole), d.spawn) < 4) continue;
    const before = ledgeReached(d);
    const saved = [hole, ice].map((i) => [i, grid.flags[i] ?? 0] as const);
    grid.setFlag(hole, TileFlag.Walkable, false);
    grid.setFlag(hole, TileFlag.Chasm, true);
    grid.setFlag(ice, TileFlag.Fragile, true);
    // The rest of the ledge must stay walkable without the thin ice.
    if (ledgeReached(d) !== before - 2) {
      for (const [i, f] of saved) grid.flags[i] = f;
      continue;
    }
    d.crevasse.add(hole).add(ice);
    setFlat(d.heights, hole, 0);
    made++;
  }
  if (made === 0) throw new GenError('no crevasse');
}

/** How many ledge tiles the elf reaches from the spawn without thin ice, curtain shut. */
function ledgeReached(d: Draft): number {
  const reach = draftReach(d, false, false);
  return d.grid.indices((i) => isLedge(d, i) && reach[i] === 1).length;
}

/** Patches of slippery ice on the ledge, never by a hole, a ramp, the camp or the mouth. */
function layIce(d: Draft, rng: Rng): void {
  const { grid } = d;
  const ends = rampEnds(d);
  const keep = (i: number): boolean => {
    if (!isLedge(d, i) || ends.has(i) || nearChasm(d, i, 2)) return false;
    const c = centre(grid, i);
    if (dist(c, d.spawn) < 2.5 || dist(c, d.lantern) < 2 || dist(c, centre(grid, d.mouth)) < 2) {
      return false;
    }
    return (d.prog[i] ?? 0) < d.mouthS - 0.15;
  };
  const want = rng.int(CAVE.icePatches.min, CAVE.icePatches.max);
  const seeds = rng.shuffle(grid.indices(keep).slice());
  let made = 0;
  for (const s of seeds) {
    if (made >= want) break;
    if (grid.has(s, TileFlag.Slippery)) continue;
    const size = rng.int(3, 5);
    const patch = [s];
    for (let k = 0; k < patch.length && patch.length < size; k++) {
      for (const dir of rng.shuffle([...DIRS])) {
        const j = step(d, patch[k] as number, dir);
        if (patch.includes(j) || !keep(j) || d.levels[j] !== d.levels[s]) continue;
        patch.push(j);
        if (patch.length >= size) break;
      }
    }
    if (patch.length < 3) continue;
    for (const i of patch) grid.setFlag(i, TileFlag.Slippery, true);
    made++;
  }
}

/** Reachable tiles from the spawn: curtain open or shut, fragile ice used or avoided. */
function draftReach(d: Draft, open: boolean, fragile: boolean): Uint8Array {
  return caveReachOn(d.grid, d.heights, d.obstacles, d.spawn, d.curtain, open, fragile);
}

function caveReachOn(
  grid: TileGrid,
  heights: HeightMap,
  obstacles: readonly Obstacle[],
  spawn: Point,
  curtain: readonly number[],
  open: boolean,
  fragile: boolean,
): Uint8Array {
  const saved = curtain.map((i) => [i, grid.flags[i] ?? 0] as const);
  for (const i of curtain) grid.setFlag(i, TileFlag.Walkable, open);
  try {
    const passable = passableMask(grid, obstacles);
    if (!fragile) {
      for (let i = 0; i < passable.length; i++) {
        if (grid.has(i, TileFlag.Fragile)) passable[i] = 0;
      }
    }
    const world = { grid, heights } as WorldData;
    return reachable(grid, passable, spawn, heightStep(world));
  } finally {
    for (const [i, f] of saved) grid.flags[i] = f;
  }
}

/** Breadth-first steps over reachable ground (one-way drops included), from a set of tiles. */
function stepsFrom(d: Draft, from: readonly number[], reach: Uint8Array): Int32Array {
  const { grid } = d;
  const out = new Int32Array(grid.flags.length).fill(-1);
  const queue = [...from];
  for (const i of from) out[i] = 0;
  const can = heightStep({ grid, heights: d.heights } as WorldData);
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q] as number;
    for (const dir of DIRS) {
      const j = step(d, i, dir);
      if (j < 0 || out[j] !== -1 || !reach[j] || !can(i, dir[0], dir[1])) continue;
      out[j] = (out[i] ?? 0) + 1;
      queue.push(j);
    }
  }
  return out;
}

/** The shortest walk (no fragile ice) from the spawn into the hall. */
function findPath(d: Draft): void {
  const { grid } = d;
  const reach = draftReach(d, true, false);
  const start = grid.worldToIndex(d.spawn.x, d.spawn.z);
  const goal = at(d, d.sx + d.m[0], d.sz + d.m[1]);
  if (!d.interior.includes(goal)) throw new GenError('hall has no middle');
  const prev = new Int32Array(grid.flags.length).fill(-2);
  prev[start] = -1;
  const queue = [start];
  const can = heightStep({ grid, heights: d.heights } as WorldData);
  const saved = d.curtain.map((i) => [i, grid.flags[i] ?? 0] as const);
  for (const i of d.curtain) grid.setFlag(i, TileFlag.Walkable, true);
  try {
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q] as number;
      if (i === goal) break;
      for (const dir of DIRS) {
        const j = step(d, i, dir);
        if (j < 0 || prev[j] !== -2 || !reach[j] || !can(i, dir[0], dir[1])) continue;
        prev[j] = i;
        queue.push(j);
      }
    }
  } finally {
    for (const [i, f] of saved) grid.flags[i] = f;
  }
  if (prev[goal] === -2) throw new GenError('no way into the cave');
  const path: number[] = [];
  for (let i = goal; i >= 0; i = prev[i] ?? -1) path.push(i);
  d.path = path.reverse();
}

/** Point in the hall `k` tiles in from the summit towards the mouth and `c` across. */
function hallPoint(d: Draft, k: number, c: number): Point {
  return {
    x: d.summit.x + d.m[0] * k + d.lat[0] * c,
    z: d.summit.z + d.m[1] * k + d.lat[1] * c,
  };
}

/** The table facing the mouth with the Grinch's stool behind it, the spruce to one side. */
function placeHall(d: Draft, rng: Rng): void {
  const { grid } = d;
  const inHall = (p: Point): boolean => {
    const i = grid.worldToIndex(p.x, p.z);
    return i >= 0 && d.kind[i] === Kind.Hall;
  };
  const side = rng.chance(0.5) ? 1 : -1;
  d.side = side;
  d.table = { ...hallPoint(d, 0, 0), rotY: Math.atan2(d.m[0], d.m[1]) };
  d.seat = hallPoint(d, -1, 0);
  d.spruce = hallPoint(d, -1, 2 * side);
  d.eyes = hallPoint(d, -CAVE.hall - 0.2, 0);
  if (![d.table, d.seat, d.spruce].every(inHall)) throw new GenError('hall too cramped');
  d.obstacles.push(
    { ...d.table, r: CAVE.tableRadius },
    { ...d.seat, r: CAVE.seatRadius },
    { ...d.spruce, r: CAVE.spruceRadius },
  );
  d.strawFloor = [hallPoint(d, 0, 2 * side), hallPoint(d, 1, side), hallPoint(d, 1, 2 * side)];
  if (!d.strawFloor.every(inHall)) throw new GenError('no floor by the spruce');
}

/**
 * The three Kūčių items on the upper turn (a short way down from the mouth), the three straw
 * ornaments farther down on the ledge's outer edge, spots a shake may slide an item to, and the
 * feet of the top ramps a snow slab may slide down onto.
 */
function placeThings(d: Draft, rng: Rng): void {
  const { grid } = d;
  const reach = draftReach(d, false, false);
  const ends = rampEnds(d);
  const onPath = new Set(d.path);
  const fromPath = stepsFrom(d, d.path, reach);
  const used: Point[] = [d.spawn, d.fire, d.lantern, centre(grid, d.mouth)];
  const free = (i: number): boolean =>
    !!reach[i] &&
    isLedge(d, i) &&
    !ends.has(i) &&
    !onPath.has(i) &&
    !grid.has(i, TileFlag.Slippery) &&
    !nearChasm(d, i) &&
    d.obstacles.every((o) => dist(centre(grid, i), o) > 1.2);
  const spaced = (p: Point, gap: number): boolean => used.every((q) => dist(p, q) >= gap);
  /** Best free tile with progress in [lo, hi], off the path where it can be. */
  const pick = (lo: number, hi: number): Point => {
    const best = rng
      .shuffle(grid.indices((i) => free(i)).slice())
      .filter((i) => {
        const s = d.prog[i] ?? 0;
        return s >= d.mouthS - hi && s <= d.mouthS - lo;
      })
      .map((i) => ({ c: centre(grid, i), s: Math.min(2, fromPath[i] ?? 0) }))
      .filter(({ c }) => spaced(c, 3))
      .sort((a, b) => b.s - a.s)[0];
    if (!best) throw new GenError('no room for a thing');
    used.push(best.c);
    return best.c;
  };
  // A quarter of a turn is about 9 m up there: short trips from the cave.
  d.items.push(pick(0.1, 0.35), pick(0.35, 0.6), pick(0.6, 0.85));
  d.straws.push(pick(0.25, 0.55), pick(0.55, 0.95), pick(0.95, 1.35));
  const spots = rng
    .shuffle(grid.indices(free).slice())
    .filter((i) => {
      const s = d.prog[i] ?? 0;
      return s >= d.mouthS - 1 && s <= d.mouthS - 0.15;
    })
    .map((i) => centre(grid, i));
  for (const p of spots) {
    if (d.itemSpots.length >= CAVE.itemSpots) break;
    if (!spaced(p, 2) || d.itemSpots.some((q) => dist(p, q) < 2)) continue;
    d.itemSpots.push(p);
  }
  if (d.itemSpots.length < 3) throw new GenError('no spots for sliding items');
  for (const r of d.ramps.slice(-3)) {
    d.slabSpots.push(centre(grid, step(d, r.tile, r.dir, -1)));
  }
}

/**
 * Torches on the cliff along the way up, one past every few ramps, against the inner wall: the
 * carried ember lights them, and a lit one keeps a new ember if this one goes out.
 */
function placeTorches(d: Draft): void {
  const { grid } = d;
  const every = Math.floor(CAVE.ramps / (CAVE.torches + 1));
  for (let k = 1; k <= CAVE.torches; k++) {
    const r = d.ramps[k * every - 1];
    if (!r) throw new GenError('no ramp for a torch');
    // The landing just past the ramp, on the inner side (against the cliff).
    const s = r.s + 0.04;
    const best = grid
      .indices((i) => isLedge(d, i) && d.levels[i] === r.level + 1 && !nearChasm(d, i))
      .map((i) => ({ i, c: centre(grid, i) }))
      .filter(({ i }) => Math.abs((d.prog[i] ?? 0) - s) < 0.05 && i !== r.tile)
      .sort((a, b) => fromSummit(d, a.c) - fromSummit(d, b.c) || a.i - b.i)[0];
    if (!best) throw new GenError('no room for a torch');
    const out = { x: best.c.x - d.summit.x, z: best.c.z - d.summit.z };
    const len = Math.hypot(out.x, out.z) || 1;
    d.torches.push({
      x: best.c.x - (out.x / len) * 0.3,
      z: best.c.z - (out.z / len) * 0.3,
      rotY: Math.atan2(out.x, out.z),
    });
  }
}

/** Rock lips over the ledge from the cliff of the turn above (path first), and in the hall. */
function placeOverhangs(d: Draft, rng: Rng): void {
  const { grid } = d;
  const ends = rampEnds(d);
  const onPath = new Set(d.path);
  const things = [
    ...d.items,
    ...d.straws,
    ...d.itemSpots,
    ...d.slabSpots,
    ...d.torches,
    d.spawn,
    d.fire,
    d.lantern,
  ];
  const candidates: (Overhang & { s: number })[] = [];
  for (const i of grid.indices((j) => isLedge(d, j))) {
    if (ends.has(i) || nearChasm(d, i) || (d.prog[i] ?? 0) > d.mouthS - 0.1) continue;
    const c = centre(grid, i);
    if (things.some((p) => dist(p, c) < 1.2)) continue;
    const ground = d.levels[i] ?? 0;
    for (const dir of DIRS) {
      const j = step(d, i, dir);
      // A wall of rock (the turn above or the summit) rising well over the ledge.
      const wall =
        j >= 0 && (d.kind[j] === Kind.Peak || (isLedge(d, j) && (d.levels[j] ?? 0) > ground + 2));
      if (!wall) continue;
      candidates.push({
        x: c.x + dir[0] * 0.22,
        z: c.z + dir[1] * 0.22,
        y: ground * CAVE.step + CAVE.lipHeight,
        ground: ground * CAVE.step,
        nx: -dir[0],
        nz: -dir[1],
        s: (onPath.has(i) ? 0 : 1) + rng.next() * 0.9,
      });
      break;
    }
  }
  candidates.sort((a, b) => a.s - b.s);
  for (const c of candidates) {
    if (d.overhangs.length >= CAVE.ledgeOverhangs) break;
    if (d.overhangs.some((q) => dist(q, c) < 3)) continue;
    d.overhangs.push({ x: c.x, z: c.z, y: c.y, ground: c.ground, nx: c.nx, nz: c.nz });
  }
  // From the hall's vault, over its floor near the walls: not over the table, seat or spruce, nor
  // in the corridor or right where it opens into the hall.
  const clear = [d.table, d.seat, d.spruce, ...d.strawFloor, hallPoint(d, 1, 0)];
  const entry = hallPoint(d, CAVE.hall, 0);
  const spots = rng.shuffle(
    d.interior
      .filter((i) => d.kind[i] === Kind.Hall)
      .map((i) => centre(grid, i))
      .filter((c) => {
        const r = fromSummit(d, c);
        return (
          clear.every((q) => dist(q, c) > 0.9) && r > 1.5 && r < CAVE.hall && dist(entry, c) > 1.5
        );
      }),
  );
  let hung = 0;
  for (const c of spots) {
    if (hung >= CAVE.ceilingOverhangs) break;
    if (d.overhangs.some((q) => dist(q, c) < 1.5)) continue;
    const out = { x: c.x - d.summit.x, z: c.z - d.summit.z };
    const len = Math.hypot(out.x, out.z) || 1;
    d.overhangs.push({
      x: c.x,
      z: c.z,
      y: d.floor + CAVE.ceiling - 0.05,
      ground: d.floor,
      nx: -out.x / len,
      nz: -out.z / len,
    });
    hung++;
  }
}

// --------------------------------------------------------------------------- world data

function finish(d: Draft, seed: number, fallback: boolean): WorldData {
  const { grid } = d;
  const mouth = centre(grid, d.mouth);
  const sites: CaveSites = {
    summit: d.summit,
    ramps: d.ramps.map((r) => r.tile),
    fire: d.fire,
    lantern: d.lantern,
    torches: d.torches,
    curtain: d.curtain,
    mouth,
    inX: -d.m[0],
    inZ: -d.m[1],
    interior: d.interior,
    floor: d.floor,
    ceiling: CAVE.ceiling,
    hallRadius: CAVE.hall,
    table: d.table,
    seat: d.seat,
    spruce: d.spruce,
    items: d.items,
    itemSpots: d.itemSpots,
    straws: d.straws,
    strawFloor: d.strawFloor,
    slabSpots: d.slabSpots,
    eyes: d.eyes,
    path: d.path,
    shards: {
      lantern: mouth,
      table: hallPoint(d, 1, 0),
      spruce: hallPoint(d, 0, d.side),
    },
  };
  const guarded = protectedTiles(d, sites);
  const interior = new Set(d.interior);
  return {
    seed,
    theme: 'cave',
    grid,
    levels: d.levels,
    spawn: d.spawn,
    tree: null,
    houses: [],
    rocks: [],
    obstacles: d.obstacles,
    protectedTiles: guarded,
    trees: [],
    props: d.props,
    sites: null,
    lakes: null,
    bridges: null,
    cave: sites,
    // Ledge lips stay off what rules must leave alone (the way into the cave); the hall's whole
    // floor is guarded from rules, but its vault keeps its own clearances above.
    overhangs: d.overhangs.filter((o) => {
      const i = grid.worldToIndex(o.x, o.z);
      return interior.has(i) || !guarded.has(i);
    }),
    chokepoints: chokepoints(d),
    laterFloor: d.curtain,
    heights: d.heights,
    fallback,
  };
}

/**
 * Tiles rules must leave alone: the camp, the lantern and the way into the cave, the cave itself,
 * every ramp with the way on and off it, goal, torch and shake spots, and every tile by a hole
 * (the crevasses, thin ice), so no sign or drift stands where the elf could fall.
 */
function protectedTiles(d: Draft, s: CaveSites): Set<number> {
  const { grid } = d;
  const out = new Set<number>(rampEnds(d));
  const mark = (p: Point): void => {
    const i = grid.worldToIndex(p.x, p.z);
    if (i >= 0) out.add(i);
  };
  const sp = grid.pos(grid.worldToIndex(d.spawn.x, d.spawn.z));
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) out.add(grid.idx(sp.x + dx, sp.z + dz));
  }
  for (const p of [s.fire, s.lantern, ...s.items, ...s.straws, ...s.itemSpots, ...s.slabSpots]) {
    mark(p);
  }
  for (const p of [...s.torches, s.shards.lantern, s.shards.table, s.shards.spruce]) mark(p);
  for (const i of s.interior) out.add(i);
  for (let k = 0; k <= 2; k++) {
    for (let c = -1; c <= 1; c++) {
      const j = step(d, step(d, d.mouth, d.m, k), d.lat, c);
      if (j >= 0) out.add(j);
    }
  }
  for (const i of grid.indices((j) => isFloor(d, j))) {
    if (grid.has(i, TileFlag.Fragile) || nearChasm(d, i)) out.add(i);
  }
  return out;
}

/** Every ramp (the only way up from its quarter) and the cave mouth, with the goals beyond them. */
function chokepoints(d: Draft): Chokepoint[] {
  const { grid } = d;
  const out: Chokepoint[] = d.ramps.map((r) => ({
    kind: 'ramp',
    ...centre(grid, r.tile),
    tile: r.tile,
    dirX: r.dir[0],
    dirZ: r.dir[1],
    guards: [...GOALS],
  }));
  out.push({
    kind: 'mouth',
    ...centre(grid, d.mouth),
    tile: d.mouth,
    dirX: -d.m[0],
    dirZ: -d.m[1],
    guards: ['table', 'spruce'],
  });
  return out;
}

// --------------------------------------------------------------------------- validation

/**
 * Reachable tiles of a cave world from its spawn. `open`: the curtain melted; `fragile`: crossing
 * fragile ice allowed (it is never the only way).
 */
export function caveReach(world: WorldData, open: boolean, fragile = false): Uint8Array {
  const s = world.cave;
  if (!s || !world.heights) return new Uint8Array(world.grid.flags.length);
  return caveReachOn(
    world.grid,
    world.heights,
    world.obstacles,
    world.spawn,
    s.curtain,
    open,
    fragile,
  );
}

/**
 * Flood fill without the thin ice, curtain shut and open. Shut: the campfire, the torches, the
 * lantern, every item, straw and shake spot and the mouth. Open: the table, the spruce, the
 * shards, the straw floor and the whole hall.
 */
export function validateCave(world: WorldData): boolean {
  const s = world.cave;
  if (!s) return false;
  const { grid } = world;
  const tile = (p: Point): number => grid.worldToIndex(p.x, p.z);
  const shut = caveReach(world, false);
  if (!shut[tile(world.spawn)]) return false;
  const near = [s.fire, s.lantern, ...s.torches];
  if (!near.every((p) => canReach(grid, shut, p, CAVE.reach))) return false;
  const outside = [...s.items, ...s.straws, ...s.itemSpots, ...s.slabSpots, s.mouth];
  if (!outside.every((p) => shut[tile(p)] === 1)) return false;
  if (s.curtain.some((i) => shut[i])) return false;
  const open = caveReach(world, true);
  if (![s.table, s.spruce].every((p) => canReach(grid, open, p, CAVE.reach))) return false;
  const inside = [s.shards.lantern, s.shards.table, s.shards.spruce, ...s.strawFloor];
  if (!inside.every((p) => open[tile(p)] === 1)) return false;
  const free = passableMask(grid, world.obstacles);
  if (!s.interior.every((i) => !free[i] || grid.has(i, TileFlag.Chasm) || open[i] === 1)) {
    return false;
  }
  // Thin ice is never the only way somewhere.
  const iced = caveReach(world, true, true);
  return iced.every((v, i) => !v || open[i] === 1 || grid.has(i, TileFlag.Fragile));
}

import { createRng, type Rng } from '../core/rng';
import { canReach, passableMask, reachable } from '../nav/reach';
import { GenError, MAX_ATTEMPTS } from './generate';
import { TileFlag, TileGrid } from './grid';
import {
  dropSide,
  edgeOpen,
  emptyHeightMap,
  RAIL_X,
  RAIL_Z,
  setFlat,
  setRamp,
  type HeightMap,
} from './height';
import type {
  Bridge,
  BridgeSites,
  Chokepoint,
  Obstacle,
  Pillar,
  Point,
  PropSpawn,
  WorldData,
} from './types';

/** The third globe is the biggest of the three (PLAN §2). */
export const BRIDGES_RADIUS = 15;

/** Hand-tuned sizes of the bridges globe. */
export const BRIDGES = {
  /** Metres per terrace level: a real drop. */
  step: 1,
  /** Depth of the abyss floor below level 0, metres. */
  abyss: 8,
  /** Tile centres farther than this from the middle are the icy slopes along the glass. */
  rim: 12.8,
  /** Pillars and bridges keep this far inside the rim (abyss between them and the slopes). */
  margin: 1.3,
  /** Rock pillars besides the camp. */
  pillars: { min: 5, max: 7 },
  /** Gaps of the broken bridge: one wooden plank each. */
  gaps: 3,
  bridgeLength: { min: 2, max: 4 },
  fireRadius: 0.35,
  beaconRadius: 0.3,
  /** How close the elf must get to use something (validation). */
  reach: 1.2,
  /** Chance that a bridge off the letter's way is fragile ice. */
  fragileChance: 0.35,
  /** Chance that a pillar deep enough has a ramp up to a higher top tier. */
  riseChance: 0.75,
  /** The highest top must be at least this level: the pillars really climb. */
  minPeak: 2,
} as const;

const MAX_LEVEL = 3;
const RIM_LEVEL = MAX_LEVEL;
const LETTER_GOAL = 'letter';
const BEACON_GOAL = 'beacons';
/** Seed of the hand-made layout used when every seed fails validation. */
const FALLBACK_SEED = 0xb41d9e;

type Dir = readonly [number, number];
const DIRS: readonly Dir[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

interface Frame {
  /** Entry tile on the near edge (grid coordinates) and the direction the pillar extends. */
  cx: number;
  cz: number;
  dx: number;
  dz: number;
  /** Rows along (dx, dz) and columns across; `o` is the entry's column. */
  rows: number;
  cols: number;
  o: number;
  /** Row of the ramp (the first row of the top tier) and its column, or -1 for a flat pillar. */
  rampRow: number;
  rampCol: number;
}

interface Draft {
  seed: number;
  grid: TileGrid;
  levels: Uint8Array;
  heights: HeightMap;
  /** -1 free; k ≥ 0 pillar k; -(b + 2) bridge b. */
  owner: Int16Array;
  pillars: Pillar[];
  frames: Frame[];
  tiles: number[][];
  bridges: Bridge[];
  gaps: number[];
  spawn: Point;
  fire: Point;
  planks: Point[];
  obstacles: Obstacle[];
  props: PropSpawn[];
  beacons: Point[];
  beaconPillars: number[];
  letterPillar: number;
}

/**
 * Seed -> the bridges globe („Griūvantys ledo tiltai“, docs/ISTORIJA.md): rock pillars over an
 * abyss, tied together by one-tile rope-and-ice bridges. The elf starts at the campfire on the
 * lowest plateau; across a broken bridge (three planks missing) the pillars climb by ramps to three
 * summits with beacons, and the farthest one holds the letter. Never throws: failed seeds retry
 * with seed + 1, then a fixed layout is used.
 */
export function generateBridges(opts: { seed: number }): WorldData {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const seed = (opts.seed + attempt) >>> 0;
    try {
      const d = build(seed);
      const world = finish(d, opts.seed, false);
      if (validateBridges(world)) return world;
    } catch (err) {
      if (!(err instanceof GenError)) console.error('Bridges generation failed', err);
    }
  }
  return fixedBridges(opts.seed);
}

/** The fixed layout: one known-good seed; `bridges.test.ts` checks it always validates. */
export function fixedBridges(seed: number): WorldData {
  return finish(build(FALLBACK_SEED), seed, true);
}

function build(seed: number): Draft {
  const radius = BRIDGES_RADIUS;
  const rng = createRng(seed).fork('bridges');
  const grid = new TileGrid(radius);
  const n = grid.flags.length;
  const d: Draft = {
    seed,
    grid,
    levels: new Uint8Array(n),
    heights: emptyHeightMap(n, BRIDGES.step, BRIDGES.abyss),
    owner: new Int16Array(n).fill(-1),
    pillars: [],
    frames: [],
    tiles: [],
    bridges: [],
    gaps: [],
    spawn: { x: 0, z: 0 },
    fire: { x: 0, z: 0 },
    planks: [],
    obstacles: [],
    props: [],
    beacons: [],
    beaconPillars: [],
    letterPillar: -1,
  };
  for (const i of grid.indices()) {
    const c = centre(grid, i);
    if (Math.hypot(c.x, c.z) > BRIDGES.rim) {
      grid.setFlag(i, TileFlag.Blocked, true);
      d.levels[i] = RIM_LEVEL;
      setFlat(d.heights, i, RIM_LEVEL * BRIDGES.step);
    } else {
      grid.setFlag(i, TileFlag.Chasm, true);
    }
  }

  placeCamp(d, rng.fork('camp'));
  growBrokenBridge(d, rng.fork('broken'));
  growPillars(d, rng.fork('pillars'));
  pickGoals(d, rng.fork('goals'));
  pickFragile(d, rng.fork('fragile'));
  placeBeacons(d);
  placeCampProps(d, rng.fork('camp-props'));
  return d;
}

// --------------------------------------------------------------------------- layout

function centre(grid: TileGrid, i: number): Point {
  const p = grid.pos(i);
  return grid.tileCenter(p.x, p.z);
}

/** Tiles of a frame, row by row; null when a tile leaves the globe. */
function frameTiles(grid: TileGrid, f: Frame): { i: number; row: number; col: number }[] | null {
  const px = -f.dz;
  const pz = f.dx;
  const out: { i: number; row: number; col: number }[] = [];
  for (let row = 0; row < f.rows; row++) {
    for (let col = 0; col < f.cols; col++) {
      const x = f.cx + f.dx * row + px * (col - f.o);
      const z = f.cz + f.dz * row + pz * (col - f.o);
      if (!grid.inGlobe(x, z)) return null;
      out.push({ i: grid.idx(x, z), row, col });
    }
  }
  return out;
}

/** Inside the ring of abyss along the rim. */
function insideRim(grid: TileGrid, i: number): boolean {
  const c = centre(grid, i);
  return Math.hypot(c.x, c.z) <= BRIDGES.rim - BRIDGES.margin;
}

/** True when every tile and its 8 neighbours are free, apart from the tiles in `allow`. */
function clear(d: Draft, tiles: readonly number[], allow: ReadonlySet<number>): boolean {
  const { grid } = d;
  const own = new Set(tiles);
  for (const i of tiles) {
    if (!insideRim(grid, i) || (d.owner[i] ?? 0) !== -1) return false;
    const p = grid.pos(i);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (own.has(j) || allow.has(j)) continue;
        if ((d.owner[j] ?? 0) !== -1) return false;
      }
    }
  }
  return true;
}

/** Lays a pillar's tiles: its level, and the ramp up to the top tier if it has one. */
function addPillar(d: Draft, f: Frame, level: number, parent: number, depth: number): number {
  const { grid } = d;
  const tiles = frameTiles(grid, f);
  if (!tiles) throw new GenError('pillar leaves the globe');
  const k = d.pillars.length;
  const top = f.rampRow >= 0 ? level + 1 : level;
  let ramp = -1;
  for (const t of tiles) {
    const lv = f.rampRow >= 0 && t.row >= f.rampRow ? top : level;
    d.owner[t.i] = k;
    grid.setFlag(t.i, TileFlag.Chasm, false);
    grid.setFlag(t.i, TileFlag.Walkable, true);
    d.levels[t.i] = lv;
    if (t.row === f.rampRow && t.col === f.rampCol) {
      ramp = t.i;
      d.levels[t.i] = level;
      setRamp(d.heights, t.i, level * BRIDGES.step, BRIDGES.step, f.dx, f.dz);
    } else {
      setFlat(d.heights, t.i, lv * BRIDGES.step);
    }
  }
  d.pillars.push({
    x0: Math.min(...tiles.map((t) => grid.pos(t.i).x)),
    z0: Math.min(...tiles.map((t) => grid.pos(t.i).z)),
    x1: Math.max(...tiles.map((t) => grid.pos(t.i).x)),
    z1: Math.max(...tiles.map((t) => grid.pos(t.i).z)),
    level,
    top,
    safe: { x: 0, z: 0 },
    parent,
    depth,
    ramp,
  });
  d.frames.push(f);
  d.tiles.push(tiles.map((t) => t.i));
  d.pillars[k] = { ...(d.pillars[k] as Pillar), safe: safeSpot(d, k, ramp) };
  return k;
}

/** The tile nearest the pillar's middle with pillar ground all around it (not the ramp). */
function safeSpot(d: Draft, k: number, ramp: number): Point {
  const { grid } = d;
  const tiles = d.tiles[k] ?? [];
  const own = new Set(tiles);
  const mid = tiles.reduce((a, i) => ({ x: a.x + centre(grid, i).x, z: a.z + centre(grid, i).z }), {
    x: 0,
    z: 0,
  });
  mid.x /= tiles.length;
  mid.z /= tiles.length;
  let best: Point | null = null;
  let bestD = Infinity;
  for (const i of tiles) {
    const p = grid.pos(i);
    let ok = true;
    for (let dz = -1; dz <= 1 && ok; dz++) {
      for (let dx = -1; dx <= 1 && ok; dx++) ok = own.has(grid.idx(p.x + dx, p.z + dz));
    }
    const c = centre(grid, i);
    const dd = Math.hypot(c.x - mid.x, c.z - mid.z);
    if (ok && i !== ramp && dd < bestD - 1e-9) {
      best = c;
      bestD = dd;
    }
  }
  if (!best) throw new GenError('pillar without a safe spot');
  return best;
}

/** The camp: the lowest, biggest plateau, out towards the glass. */
function placeCamp(d: Draft, rng: Rng): void {
  const { grid } = d;
  for (let n = 0; n < 40; n++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(7.4, 8.8);
    const cx = Math.round(Math.cos(a) * r) + grid.radius;
    const cz = Math.round(Math.sin(a) * r) + grid.radius;
    const dir = rng.pick(DIRS);
    // A 5 × 5 or 5 × 4 plateau: the entry tile is just a corner of the frame here.
    const rows = rng.chance(0.5) ? 5 : 4;
    const f: Frame = {
      cx: cx - dir[0] * 2,
      cz: cz - dir[1] * 2,
      dx: dir[0],
      dz: dir[1],
      rows,
      cols: 5,
      o: 2,
      rampRow: -1,
      rampCol: -1,
    };
    const tiles = frameTiles(grid, f);
    if (
      !tiles ||
      !clear(
        d,
        tiles.map((t) => t.i),
        new Set(),
      )
    )
      continue;
    addPillar(d, f, 0, -1, 0);
    const camp = d.pillars[0] as Pillar;
    d.spawn = { ...camp.safe };
    return;
  }
  throw new GenError('no room for the camp');
}

/** Tiles on side (dx, dz) of a pillar a bridge can leave from: its top, not a corner or ramp. */
function exitTiles(d: Draft, k: number, dx: number, dz: number): number[] {
  const { grid } = d;
  const p = d.pillars[k] as Pillar;
  const f = d.frames[k] as Frame;
  // Never back the way its own bridge came in.
  if (k > 0 && dx === -f.dx && dz === -f.dz) return [];
  const own = new Set(d.tiles[k]);
  const out: number[] = [];
  for (const i of d.tiles[k] ?? []) {
    const t = grid.pos(i);
    if (!grid.inGlobe(t.x + dx, t.z + dz) || own.has(grid.idx(t.x + dx, t.z + dz))) continue;
    const sideA = grid.idx(t.x - dz, t.z + dx);
    const sideB = grid.idx(t.x + dz, t.z - dx);
    if (!own.has(sideA) || !own.has(sideB)) continue;
    if (i === p.ramp || (d.levels[i] ?? 0) !== p.top) continue;
    if ((d.owner[grid.idx(t.x + dx, t.z + dz)] ?? 0) !== -1) continue;
    out.push(i);
  }
  return out;
}

interface GrowSpec {
  parent: number;
  dir: Dir;
  /** 0..1: which exit tile along the side. */
  exit: number;
  len: number;
  rows: number;
  cols: number;
  /** 0..1: where across the new pillar its entry is. */
  offset: number;
  rise: boolean;
  /** 0..1: which column the ramp is in. */
  rampAt: number;
  /** Tiles of the bridge (from the parent) that are gaps, not floor. */
  gaps: number;
}

/** Adds a bridge and the pillar at its far end; false when it does not fit. */
function grow(d: Draft, g: GrowSpec): boolean {
  const { grid } = d;
  const [dx, dz] = g.dir;
  const exits = exitTiles(d, g.parent, dx, dz);
  if (exits.length === 0) return false;
  const e = exits[Math.min(exits.length - 1, Math.floor(g.exit * exits.length))] as number;
  const ep = grid.pos(e);
  const bridge: number[] = [];
  for (let k = 1; k <= g.len; k++) {
    if (!grid.inGlobe(ep.x + dx * k, ep.z + dz * k)) return false;
    bridge.push(grid.idx(ep.x + dx * k, ep.z + dz * k));
  }
  const cx = ep.x + dx * (g.len + 1);
  const cz = ep.z + dz * (g.len + 1);
  const level = d.levels[e] ?? 0;
  const rise = g.rise && g.rows >= 4 && level < MAX_LEVEL;
  const o = 1 + Math.min(g.cols - 3, Math.floor(g.offset * (g.cols - 2)));
  const f: Frame = {
    cx,
    cz,
    dx,
    dz,
    rows: g.rows,
    cols: g.cols,
    o,
    rampRow: rise ? 2 : -1,
    rampCol: rise ? 1 + Math.min(g.cols - 3, Math.floor(g.rampAt * (g.cols - 2))) : -1,
  };
  const tiles = frameTiles(grid, f);
  if (!tiles) return false;
  // The bridge's first tile may touch its own pillar; everything else keeps a gap of abyss.
  const parentTiles = new Set(d.tiles[g.parent]);
  if (!clear(d, bridge.slice(0, 1), parentTiles)) return false;
  if (!clear(d, [...bridge.slice(1), ...tiles.map((t) => t.i)], new Set(bridge.slice(0, 1)))) {
    return false;
  }
  const b = d.bridges.length;
  const parent = d.pillars[g.parent] as Pillar;
  const to = addPillar(d, f, level, g.parent, parent.depth + 1);
  const rail = dx !== 0 ? RAIL_X : RAIL_Z;
  bridge.forEach((i, k) => {
    d.owner[i] = -(b + 2);
    d.levels[i] = level;
    setFlat(d.heights, i, level * BRIDGES.step);
    d.heights.rails[i] = rail;
    const gap = k >= bridge.length - g.gaps;
    if (gap) {
      d.gaps.push(i);
      return;
    }
    grid.setFlag(i, TileFlag.Chasm, false);
    grid.setFlag(i, TileFlag.Walkable, true);
  });
  d.bridges.push({
    from: g.parent,
    to,
    tiles: bridge,
    dirX: dx,
    dirZ: dz,
    level,
    fragile: false,
  });
  return true;
}

/** The broken bridge: from the camp towards the middle, a stub and then three missing planks. */
function growBrokenBridge(d: Draft, rng: Rng): void {
  const camp = d.pillars[0] as Pillar;
  const toMiddle = (dir: Dir): number => -(camp.safe.x * dir[0] + camp.safe.z * dir[1]);
  const dirs = rng.shuffle([...DIRS]).sort((a, b) => toMiddle(b) - toMiddle(a));
  for (const dir of dirs) {
    for (let n = 0; n < 6; n++) {
      const ok = grow(d, {
        parent: 0,
        dir,
        exit: rng.next(),
        len: BRIDGES.gaps + 1,
        rows: rng.int(4, 5),
        cols: rng.int(3, 5),
        offset: rng.next(),
        rise: rng.chance(BRIDGES.riseChance),
        rampAt: rng.next(),
        gaps: BRIDGES.gaps,
      });
      if (ok) return;
    }
  }
  throw new GenError('no room for the broken bridge');
}

/** More pillars beyond the first, each tied to one already there by a bridge. */
function growPillars(d: Draft, rng: Rng): void {
  const want = 1 + rng.int(BRIDGES.pillars.min, BRIDGES.pillars.max);
  for (let n = 0; n < 500 && d.pillars.length < want; n++) {
    const ok = grow(d, {
      parent: rng.int(1, d.pillars.length - 1),
      dir: rng.pick(DIRS),
      exit: rng.next(),
      len: rng.int(BRIDGES.bridgeLength.min, BRIDGES.bridgeLength.max),
      rows: rng.pick([3, 4, 4, 5, 5]),
      cols: rng.int(3, 5),
      offset: rng.next(),
      rise: rng.chance(BRIDGES.riseChance),
      rampAt: rng.next(),
      gaps: 0,
    });
    if (!ok) continue;
  }
  if (d.pillars.length < 1 + BRIDGES.pillars.min) throw new GenError('too few pillars');
  if (Math.max(...d.pillars.map((p) => p.top)) < BRIDGES.minPeak) throw new GenError('too flat');
}

/** Whether pillar `k` lies beyond pillar `root` (or is it). */
function under(d: Draft, k: number, root: number): boolean {
  for (let i = k; i >= 0; i = d.pillars[i]?.parent ?? -1) if (i === root) return true;
  return false;
}

/** The farthest pillar holds the letter; the three highest others are the summits. */
function pickGoals(d: Draft, rng: Rng): void {
  const { spawn } = d;
  const far = (k: number): number => {
    const p = d.pillars[k] as Pillar;
    return p.depth * 100 + Math.hypot(p.safe.x - spawn.x, p.safe.z - spawn.z);
  };
  const rest = d.pillars.map((_, k) => k).filter((k) => k >= 2);
  const letter = [...rest].sort((a, b) => far(b) - far(a) || a - b)[0];
  if (letter === undefined || (d.pillars[letter]?.depth ?? 0) < 3) {
    throw new GenError('no long route for the letter');
  }
  d.letterPillar = letter;
  const summits = rest
    .filter((k) => k !== letter && (d.pillars[k]?.top ?? 0) > 0)
    .map((k) => ({ k, s: rng.next() }))
    .sort((a, b) => {
      const pa = d.pillars[a.k] as Pillar;
      const pb = d.pillars[b.k] as Pillar;
      return pb.top - pa.top || pb.depth - pa.depth || a.s - b.s;
    })
    .slice(0, 3)
    .map((x) => x.k);
  if (summits.length < 3) throw new GenError('too few summits');
  d.beaconPillars = summits.sort((a, b) => a - b);
}

/** Every bridge on the way to the letter is fragile ice, and some others. */
function pickFragile(d: Draft, rng: Rng): void {
  for (const b of d.bridges.slice(1)) {
    const toLetter = under(d, d.letterPillar, b.to);
    b.fragile = toLetter || rng.chance(BRIDGES.fragileChance);
  }
  const offLetterWay = d.bridges.slice(1).filter((b) => !under(d, d.letterPillar, b.to));
  if (offLetterWay.length === 0) throw new GenError('no branch for a solid span');
  const onSummitWay = d.bridges.some(
    (b, k) => k > 0 && b.fragile && d.beaconPillars.some((s) => under(d, s, b.to)),
  );
  if (!onSummitWay) {
    const deepest = [...d.beaconPillars].sort(
      (a, b) => (d.pillars[b]?.depth ?? 0) - (d.pillars[a]?.depth ?? 0) || a - b,
    )[0];
    const into = d.bridges.find((b) => b.to === deepest);
    if (into && into !== d.bridges[0]) into.fragile = true;
  }
  if (offLetterWay.every((b) => b.fragile)) {
    const solid =
      offLetterWay.find((b) => !d.beaconPillars.some((s) => under(d, s, b.to))) ?? offLetterWay[0];
    if (solid) solid.fragile = false;
  }
  if (!d.bridges.some((b) => b.fragile && d.beaconPillars.some((s) => under(d, s, b.to)))) {
    throw new GenError('no fragile bridge on the route to a summit');
  }
  for (const b of d.bridges) {
    if (b.fragile) for (const i of b.tiles) d.grid.setFlag(i, TileFlag.Fragile, true);
  }
}

/** A beacon on each summit's top, away from its ramp, bridges and safe spot. */
function placeBeacons(d: Draft): void {
  const { grid } = d;
  for (const k of d.beaconPillars) {
    const p = d.pillars[k] as Pillar;
    const keep: Point[] = [p.safe];
    if (p.ramp >= 0) keep.push(centre(grid, p.ramp));
    for (const i of d.tiles[k] ?? []) {
      const t = grid.pos(i);
      for (const [dx, dz] of DIRS) {
        const j = grid.idx(t.x + dx, t.z + dz);
        if ((d.owner[j] ?? -1) < -1 || d.gaps.includes(j)) keep.push(centre(grid, i));
      }
    }
    let best: Point | null = null;
    let bestD = -1;
    for (const i of d.tiles[k] ?? []) {
      if ((d.levels[i] ?? 0) !== p.top || i === p.ramp) continue;
      const c = centre(grid, i);
      const dd = Math.min(...keep.map((q) => Math.hypot(q.x - c.x, q.z - c.z)));
      if (dd > bestD + 1e-9) {
        best = c;
        bestD = dd;
      }
    }
    if (!best || bestD < 0.99) throw new GenError('no room for a beacon');
    d.beacons.push(best);
    d.obstacles.push({ ...best, r: BRIDGES.beaconRadius });
  }
}

/** The campfire beside the spawn, firewood, and the three planks on the far side of the camp. */
function placeCampProps(d: Draft, rng: Rng): void {
  const { grid } = d;
  const camp = d.tiles[0] ?? [];
  const stub = d.bridges[0]?.tiles[0] ?? -1;
  const stubAt = centre(grid, stub);
  const spawnTile = grid.worldToIndex(d.spawn.x, d.spawn.z);
  const near = (i: number, j: number): boolean => {
    const a = grid.pos(i);
    const b = grid.pos(j);
    return Math.abs(a.x - b.x) <= 1 && Math.abs(a.z - b.z) <= 1;
  };
  // Inner camp tiles: all eight neighbours are camp floor, so nothing stands at the cliff edge.
  const inCamp = new Set(camp);
  const inner = (i: number): boolean => {
    const p = grid.pos(i);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!grid.inGlobe(p.x + dx, p.z + dz) || !inCamp.has(grid.idx(p.x + dx, p.z + dz))) {
          return false;
        }
      }
    }
    return true;
  };
  const spawnAt = centre(grid, spawnTile);
  const logsFor = (c: Point): { x: number; z: number; away: number } => {
    const away = Math.atan2(c.z - spawnAt.z, c.x - spawnAt.x);
    return { x: c.x + Math.cos(away) * 0.55, z: c.z + Math.sin(away) * 0.55, away };
  };
  // The fire on an inner tile by the spawn (next to it if there is room), away from the bridge;
  // its firewood lies on inner ground too.
  const fireTile = camp
    .filter((i) => i !== spawnTile && inner(i))
    .map((i) => ({ i, c: centre(grid, i) }))
    .filter(({ c }) => Math.hypot(c.x - spawnAt.x, c.z - spawnAt.z) <= 2.3)
    .filter(({ c }) => {
      const logs = grid.worldToIndex(logsFor(c).x, logsFor(c).z);
      return logs >= 0 && inner(logs);
    })
    .sort(
      (a, b) =>
        Number(!near(a.i, spawnTile)) - Number(!near(b.i, spawnTile)) ||
        Math.hypot(b.c.x - stubAt.x, b.c.z - stubAt.z) -
          Math.hypot(a.c.x - stubAt.x, a.c.z - stubAt.z) ||
        a.i - b.i,
    )[0];
  if (!fireTile) throw new GenError('no room for the fire');
  d.fire = fireTile.c;
  d.obstacles.push({ ...d.fire, r: BRIDGES.fireRadius });
  const logs = logsFor(d.fire);
  d.props.push({ kind: 'logs', x: logs.x, z: logs.z, rotY: logs.away, scale: 0.7 });

  // Planks: camp tiles not by the spawn, fire or bridge, the farther from the bridge the likelier.
  const exit = grid.worldToIndex(
    stubAt.x - (d.bridges[0]?.dirX ?? 0),
    stubAt.z - (d.bridges[0]?.dirZ ?? 0),
  );
  const spots = camp
    .filter((i) => !near(i, spawnTile) && i !== fireTile.i && !near(i, exit))
    .map((i) => ({ i, c: centre(grid, i), s: rng.next() }))
    .sort(
      (a, b) =>
        // Away from the cliff edge where there is room, then far from the bridge.
        Number(!inner(a.i)) - Number(!inner(b.i)) ||
        Math.hypot(b.c.x - stubAt.x, b.c.z - stubAt.z) +
          b.s -
          (Math.hypot(a.c.x - stubAt.x, a.c.z - stubAt.z) + a.s),
    );
  for (const s of spots) {
    if (d.planks.length >= BRIDGES.gaps) break;
    if (d.planks.some((p) => Math.hypot(p.x - s.c.x, p.z - s.c.z) < 1.4)) continue;
    d.planks.push({ x: s.c.x + rng.range(-0.15, 0.15), z: s.c.z + rng.range(-0.15, 0.15) });
  }
  if (d.planks.length < BRIDGES.gaps) throw new GenError('no room for the planks');
}

// --------------------------------------------------------------------------- world data

function finish(d: Draft, seed: number, fallback: boolean): WorldData {
  const { grid } = d;
  const pillars = d.pillars;
  const letterPillar = pillars[d.letterPillar] as Pillar;
  const letter = letterPillar.safe;
  const letterSpots = pillars
    .map((p, k) => ({ p, k }))
    .filter(({ p, k }) => k >= 2 && k !== d.letterPillar && p.depth >= 2)
    .map(({ p }) => p.safe);
  if (letterSpots.length === 0) letterSpots.push(letter);
  const mid = d.beacons.reduce((a, b) => ({ x: a.x + b.x / 3, z: a.z + b.z / 3 }), { x: 0, z: 0 });
  const beamPillar = pillars
    .map((p, k) => ({ p, k }))
    .filter(({ k }) => k >= 1 && !d.beaconPillars.includes(k))
    .sort(
      (a, b) =>
        Math.hypot(a.p.safe.x - mid.x, a.p.safe.z - mid.z) -
          Math.hypot(b.p.safe.x - mid.x, b.p.safe.z - mid.z) || a.k - b.k,
    )[0];
  const sites: BridgeSites = {
    pillars,
    bridges: d.bridges,
    gaps: d.gaps,
    planks: d.planks,
    fire: d.fire,
    beacons: d.beacons,
    beaconPillars: d.beaconPillars,
    bridgeShard: (pillars[1] as Pillar).safe,
    beamShard: beamPillar ? beamPillar.p.safe : (pillars[1] as Pillar).safe,
    letter,
    letterPillar: d.letterPillar,
    letterSpots,
  };
  const world: WorldData = {
    seed,
    theme: 'bridges',
    grid,
    levels: d.levels,
    spawn: d.spawn,
    tree: null,
    houses: [],
    rocks: [],
    obstacles: d.obstacles,
    protectedTiles: protectedTiles(d, sites),
    trees: [],
    props: d.props,
    sites: null,
    lakes: null,
    bridges: sites,
    chokepoints: chokepoints(d),
    laterFloor: d.gaps,
    heights: d.heights,
    fallback,
  };
  markDrops(world);
  return world;
}

/**
 * Ledges the elf may hop down: a flat tile one level above a flat neighbour, no rails, neither
 * a gap nor fragile ice, and only where the ground below already leads back up to the ledge
 * (the same area before any drop, with the broken bridge still broken and the props in the way).
 * So a hop is a shortcut: it never strands the elf, skips the repair or gets round a gate.
 */
function markDrops(world: WorldData): void {
  const { grid, heights } = world;
  if (!heights) return;
  const passable = passableMask(grid, world.obstacles);
  const step = heightStep(world);
  const area = new Int32Array(grid.flags.length).fill(-1);
  let areas = 0;
  for (let i = 0; i < area.length; i++) {
    if (area[i] !== -1 || !passable[i] || !grid.has(i, TileFlag.Walkable)) continue;
    if (grid.has(i, TileFlag.Chasm)) continue;
    const c = grid.pos(i);
    const seen = reachable(grid, passable, grid.tileCenter(c.x, c.z), step);
    seen.forEach((v, j) => {
      if (v) area[j] = areas;
    });
    areas++;
  }
  const c = heights.corners;
  const flat = (i: number): number | null => {
    const y = c[i * 4] ?? 0;
    for (let k = 1; k < 4; k++) if (Math.abs((c[i * 4 + k] ?? 0) - y) > 0.01) return null;
    return y;
  };
  const later = new Set(world.laterFloor);
  const plain = (i: number): boolean =>
    area[i] !== -1 &&
    (heights.rails[i] ?? 0) === 0 &&
    !later.has(i) &&
    !grid.has(i, TileFlag.Fragile) &&
    flat(i) !== null;
  for (let a = 0; a < area.length; a++) {
    if (!plain(a)) continue;
    const p = grid.pos(a);
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
      const b = grid.idx(p.x + dx, p.z + dz);
      if (!plain(b) || area[b] !== area[a]) continue;
      const drop = (flat(a) ?? 0) - (flat(b) ?? 0);
      if (Math.abs(drop - heights.step) > 0.01) continue;
      heights.drops[a] = (heights.drops[a] ?? 0) | dropSide(dx, dz);
    }
  }
}

/**
 * Tiles rules must leave alone: the spawn, goal sites, every bridge and ramp, and every pillar
 * tile at the edge of the abyss (no sign or drift right by a drop).
 */
function protectedTiles(d: Draft, s: BridgeSites): Set<number> {
  const { grid } = d;
  const out = new Set<number>();
  const at = (p: Point): void => {
    const i = grid.worldToIndex(p.x, p.z);
    if (i >= 0) out.add(i);
  };
  for (const p of [d.spawn, s.fire, ...s.planks, ...s.beacons, s.letter, ...s.letterSpots]) at(p);
  for (const p of [s.bridgeShard, s.beamShard]) at(p);
  for (const b of s.bridges) for (const i of b.tiles) out.add(i);
  for (const p of s.pillars) {
    if (p.ramp < 0) continue;
    out.add(p.ramp);
    // Keep the way on and off a ramp clear: two tiles beyond its foot and its top (its sides
    // are walls), so no sign or drift stands right in front of the slope.
    const c = d.heights.corners;
    const r = grid.pos(p.ramp);
    const alongX = Math.abs((c[p.ramp * 4] ?? 0) - (c[p.ramp * 4 + 1] ?? 0)) > 0.01;
    for (const s of [-1, 1]) {
      for (const k of [1, 2]) {
        const x = r.x + (alongX ? s * k : 0);
        const z = r.z + (alongX ? 0 : s * k);
        if (grid.inGlobe(x, z)) out.add(grid.idx(x, z));
      }
    }
  }
  for (const tiles of d.tiles) {
    for (const i of tiles) {
      const t = grid.pos(i);
      let edge = false;
      for (let dz = -1; dz <= 1 && !edge; dz++) {
        for (let dx = -1; dx <= 1 && !edge; dx++) {
          const x = t.x + dx;
          const z = t.z + dz;
          edge = !grid.inGlobe(x, z) || (d.owner[grid.idx(x, z)] ?? -1) < 0;
        }
      }
      if (edge) out.add(i);
    }
  }
  return out;
}

/** Bridge entrances and ramps, with the goals that lie only beyond them. */
function chokepoints(d: Draft): Chokepoint[] {
  const { grid } = d;
  const guards = (root: number, self: boolean): string[] => {
    const out: string[] = [];
    const inside = (k: number): boolean =>
      self ? under(d, k, root) : k !== root && under(d, k, root);
    if (d.beaconPillars.some(inside)) out.push(BEACON_GOAL);
    if (inside(d.letterPillar)) out.push(LETTER_GOAL);
    return out;
  };
  const out: Chokepoint[] = [];
  d.bridges.forEach((b, k) => {
    const first = b.tiles[0] as number;
    out.push({
      kind: 'bridge',
      ...centre(grid, first),
      tile: first,
      dirX: b.dirX,
      dirZ: b.dirZ,
      guards: k === 0 ? ['bridge', ...guards(b.to, true)] : guards(b.to, true),
    });
  });
  d.pillars.forEach((p, k) => {
    if (p.ramp < 0) return;
    const f = d.frames[k] as Frame;
    const tops = d.beaconPillars.includes(k) ? [BEACON_GOAL] : [];
    const letter = (d.pillars[d.letterPillar] as Pillar).safe;
    if (k === d.letterPillar && d.levels[grid.worldToIndex(letter.x, letter.z)] === p.top) {
      tops.push(LETTER_GOAL);
    }
    const beyond = guards(k, false);
    out.push({
      kind: 'ramp',
      ...centre(grid, p.ramp),
      tile: p.ramp,
      dirX: f.dx,
      dirZ: f.dz,
      guards: [...new Set([...tops, ...beyond])],
    });
  });
  return out;
}

// --------------------------------------------------------------------------- validation

/** Steps the elf can take on the terraces: open edges, never into the abyss. */
export function heightStep(world: WorldData): (from: number, dx: number, dz: number) => boolean {
  const { grid } = world;
  return (from, dx, dz) => {
    const p = grid.pos(from);
    const j = grid.idx(p.x + dx, p.z + dz);
    return !grid.has(j, TileFlag.Chasm) && edgeOpen(world, from, dx, dz);
  };
}

/**
 * Reachable tiles from the spawn with walkable height. `mended`: as if the broken bridge's gaps
 * were floor already (the planks laid).
 */
export function bridgesReach(
  world: WorldData,
  mended: boolean,
  obstacles: readonly Obstacle[] = world.obstacles,
): Uint8Array {
  const { grid } = world;
  const later = mended ? world.laterFloor.map((i) => [i, grid.flags[i] ?? 0] as const) : [];
  for (const [i] of later) {
    grid.setFlag(i, TileFlag.Chasm, false);
    grid.setFlag(i, TileFlag.Walkable, true);
  }
  try {
    return reachable(grid, passableMask(grid, obstacles), world.spawn, heightStep(world));
  } finally {
    for (const [i, flags] of later) grid.flags[i] = flags;
  }
}

/**
 * Flood fill in both states of the broken bridge. Before it is mended the planks and the stub's
 * end must be reachable; after, every pillar, beacon, the letter and its spots, and the shards.
 */
export function validateBridges(world: WorldData): boolean {
  const s = world.bridges;
  if (!s) return false;
  const { grid } = world;
  const before = bridgesReach(world, false);
  if (!before[grid.worldToIndex(world.spawn.x, world.spawn.z)]) return false;
  if (!s.planks.every((p) => canReach(grid, before, p, BRIDGES.reach))) return false;
  const stub = s.bridges[0]?.tiles.find((i) => !s.gaps.includes(i));
  if (stub === undefined || !before[stub]) return false;
  const after = bridgesReach(world, true);
  if (!s.pillars.every((p) => after[grid.worldToIndex(p.safe.x, p.safe.z)] === 1)) return false;
  if (!s.beacons.every((b) => canReach(grid, after, b, BRIDGES.reach))) return false;
  const spots = [s.letter, ...s.letterSpots, s.bridgeShard, s.beamShard];
  return spots.every((p) => after[grid.worldToIndex(p.x, p.z)] === 1);
}

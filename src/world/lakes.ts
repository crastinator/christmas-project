import { createRng, type Rng } from '../core/rng';
import type { PresentColor } from '../events/bus';
import { canReach, passableMask, reachable } from '../nav/reach';
import {
  angleGap,
  cheapestPath,
  clamp,
  dist,
  GenError,
  MAX_ATTEMPTS,
  nearRoad,
  relax,
  smoothstep,
} from './generate';
import { TileFlag, TileGrid } from './grid';
import { fbm } from './noise';
import { facingCentre } from './templates';
import type {
  Facing,
  FirVariant,
  IceBlock,
  Lake,
  LakeSites,
  Obstacle,
  Point,
  PropSpawn,
  Rock,
  TreeSpawn,
  WorldData,
} from './types';

/** The second globe is a little bigger than the forest (PLAN §2). */
export const LAKES_RADIUS = 13;

/** Hand-tuned sizes of the lakes globe, metres. */
export const LAKES = {
  big: { min: 3.6, max: 4.0 },
  small: { min: 2.1, max: 2.35 },
  /** Snow kept between two lakes (the paths run there). */
  shoreGap: 1.8,
  /** The spawn stands this far from the big lake's mean shore. */
  spawnFromShore: 2.4,
  starRadius: 2.2,
  blockRadius: 0.45,
  /** Blocks in the same lake are this far apart along its axis. */
  blockSpacing: 1.4,
  /** A run-up the elf can take straight at a block: metres of open floor or ice. */
  runUp: 2,
  shelterBack: 1.7,
  shelterHalfWidth: 0.6,
  shelterRadius: 0.55,
  fireSide: 1.3,
  fireRadius: 0.35,
} as const;

const BLOCK_COLORS: readonly PresentColor[] = ['red', 'blue', 'green'];
/** Clearance from the elf's centre, as in src/nav/reach.ts. */
const ELF = 0.35;
const ROCK_FLOOR = 1.9;
const MIN_ROCKS = 2;
/** Crossing a lake costs this much more than walking around it (paths keep to the shore). */
const ICE_PATH_COST = 60;

/** Parameters of the hand-made layout (no noise): used when every seed fails validation. */
export interface FixedLakes {
  bigAngle: number;
  bigDist: number;
  spawnAngle: number;
  smallAngles: [number, number];
}

const FALLBACK_LAKES: FixedLakes = {
  bigAngle: Math.PI * 0.5,
  bigDist: 1,
  spawnAngle: Math.PI * 1.5,
  smallAngles: [Math.PI * 1.15, Math.PI * 1.9],
};

interface LakeShape extends Point {
  r: number;
  /** Shore wobble: radius × (1 + a sin(2θ + p) + b sin(3θ + q)). */
  a: number;
  p: number;
  b: number;
  q: number;
}

interface Draft {
  seed: number;
  grid: TileGrid;
  levels: Uint8Array;
  spawn: Point;
  rocks: Rock[];
  obstacles: Obstacle[];
  protectedTiles: Set<number>;
  trees: TreeSpawn[];
  props: PropSpawn[];
  lakes: LakeSites;
  decor: Set<Obstacle>;
}

/**
 * Seed -> the lakes globe („Užšalę ežerai“, docs/ISTORIJA.md): a big lake with the star pattern
 * and the wind-blown letter, two small lakes with the frozen presents, a shelter with a campfire
 * on the shore where the elf starts, paths between them and hills along the glass. Never throws:
 * failed seeds retry with seed + 1, then the hand-made layout is used.
 */
export function generateLakes(opts: { seed: number }): WorldData {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const seed = (opts.seed + attempt) >>> 0;
    try {
      const draft = build(seed, null);
      if (validateLakes(draft) || (clearDecor(draft) && validateLakes(draft))) {
        return finish(draft, opts.seed, false);
      }
    } catch (err) {
      if (!(err instanceof GenError)) console.error('Lakes generation failed', err);
    }
  }
  return fixedLakes(opts.seed);
}

/** The hand-made lakes: fixed places, no noise; `lakes.test.ts` checks it always validates. */
export function fixedLakes(seed: number): WorldData {
  const draft = build(0x1ace, FALLBACK_LAKES);
  if (!validateLakes(draft)) clearDecor(draft);
  return finish(draft, seed, true);
}

function finish(d: Draft, seed: number, fallback: boolean): WorldData {
  // A shake may only slide a block where it can still be hit with a run-up.
  const blocks = new Set<Obstacle>(d.lakes.blocks);
  const open = blockRunUpFloor(
    d.grid,
    d.obstacles.filter((o) => !blocks.has(o)),
    d.spawn,
  );
  d.lakes.blockSpots = d.lakes.blockSpots.filter(
    (s) => runUpFrom({ ...s, r: LAKES.blockRadius }, open) !== null,
  );
  return {
    seed,
    theme: 'lakes',
    grid: d.grid,
    levels: d.levels,
    spawn: d.spawn,
    tree: null,
    houses: [],
    rocks: d.rocks,
    obstacles: d.obstacles,
    protectedTiles: d.protectedTiles,
    trees: d.trees,
    props: d.props,
    sites: null,
    lakes: d.lakes,
    bridges: null,
    // The star's points: the pattern needs every one of them.
    chokepoints: d.lakes.star.points.map((p) => {
      const dx = p.x - d.lakes.star.x;
      const dz = p.z - d.lakes.star.z;
      const len = Math.hypot(dx, dz) || 1;
      return {
        kind: 'site' as const,
        x: p.x,
        z: p.z,
        tile: d.grid.worldToIndex(p.x, p.z),
        dirX: -dx / len,
        dirZ: -dz / len,
        guards: ['star'],
      };
    }),
    laterFloor: [],
    heights: null,
    fallback,
  };
}

function clearDecor(d: Draft): boolean {
  if (d.decor.size === 0) return false;
  d.obstacles = d.obstacles.filter((o) => !d.decor.has(o));
  const at = (p: Point): boolean => [...d.decor].some((o) => o.x === p.x && o.z === p.z);
  d.trees = d.trees.filter((t) => !at(t));
  d.props = d.props.filter((p) => !at(p));
  d.decor.clear();
  return true;
}

function polar(c: Point, a: number, r: number): Point {
  return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
}

function inShape(s: LakeShape, x: number, z: number, grow = 0): boolean {
  const dx = x - s.x;
  const dz = z - s.z;
  const t = Math.atan2(dz, dx);
  const edge = s.r * (1 + s.a * Math.sin(2 * t + s.p) + s.b * Math.sin(3 * t + s.q)) + grow;
  return dx * dx + dz * dz < edge * edge;
}

/** Furthest the wobbly shore reaches from the centre. */
function reachOf(s: LakeShape): number {
  return s.r * (1 + s.a + s.b);
}

function shape(rng: Rng, c: Point, r: number, wobble: number, fixed: boolean): LakeShape {
  return {
    ...c,
    r,
    a: fixed ? wobble * 0.6 : rng.range(0.5, 1) * wobble,
    p: fixed ? 0.4 : rng.range(0, Math.PI * 2),
    b: fixed ? wobble * 0.4 : rng.range(0.3, 0.6) * wobble,
    q: fixed ? 1.3 : rng.range(0, Math.PI * 2),
  };
}

function build(seed: number, fixed: FixedLakes | null): Draft {
  const radius = LAKES_RADIUS;
  const rng = createRng(seed).fork('lakes');
  const grid = new TileGrid(radius);
  const levels = new Uint8Array(grid.flags.length);
  const tiles = grid.indices();
  const centre = (i: number): Point => {
    const p = grid.pos(i);
    return grid.tileCenter(p.x, p.z);
  };

  // Hills along the glass, open ground inside.
  const hs = rng.fork('heightmap').int(0, 0x7fffffff);
  for (const i of tiles) {
    const c = centre(i);
    const r = Math.hypot(c.x, c.z) / radius;
    const n = fixed ? 0.5 : fbm(hs, c.x * 0.2 + 30, c.z * 0.2 + 30);
    const h = smoothstep(0.68, 1.02, r) * 3.4 + (n - 0.5) * 2.2;
    levels[i] = clamp(Math.round(h), 0, 3);
  }
  relax(grid, levels);

  // The big lake near the middle, the spawn on its shore, two small lakes further out.
  const pois = rng.fork('pois');
  const bigAngle = fixed ? fixed.bigAngle : pois.range(0, Math.PI * 2);
  const bigDist = fixed ? fixed.bigDist : pois.range(0, 1.2);
  const big = shape(
    pois,
    polar({ x: 0, z: 0 }, bigAngle, bigDist),
    fixed ? 3.8 : pois.range(LAKES.big.min, LAKES.big.max),
    0.08,
    fixed !== null,
  );
  const spawnAngles = fixed
    ? [fixed.spawnAngle]
    : pois.shuffle(Array.from({ length: 24 }, (_, k) => (k / 24) * Math.PI * 2));
  const spawn = spawnAngles
    .map((a) => polar(big, a, big.r + LAKES.spawnFromShore))
    .find((p) => Math.hypot(p.x, p.z) <= radius - 3.4);
  if (!spawn) throw new GenError('no shore for the spawn');

  const smallFits = (s: LakeShape, others: readonly LakeShape[]): boolean =>
    Math.hypot(s.x, s.z) + reachOf(s) <= radius - 1.4 &&
    dist(s, big) - reachOf(big) - reachOf(s) >= LAKES.shoreGap &&
    dist(s, spawn) >= reachOf(s) + 2.2 &&
    others.every((o) => dist(s, o) - reachOf(o) - reachOf(s) >= LAKES.shoreGap + 1.5);
  const smalls: LakeShape[] = [];
  if (fixed) {
    for (const a of fixed.smallAngles) {
      const s = shape(pois, polar({ x: 0, z: 0 }, a, 8.9), 2.2, 0.06, true);
      if (!smallFits(s, smalls)) throw new GenError('fixed small lake does not fit');
      smalls.push(s);
    }
  } else {
    const spots: { a: number; d: number }[] = [];
    for (let k = 0; k < 36; k++) for (const d of [8, 8.5, 9]) spots.push({ a: k * 10, d });
    const order = pois.shuffle(spots);
    // The first small lake is the near one: the tutorial blocks are a short walk away.
    const candidates = order
      .map(({ a, d }) =>
        shape(
          pois,
          polar({ x: 0, z: 0 }, (a * Math.PI) / 180, d),
          pois.range(LAKES.small.min, LAKES.small.max),
          0.06,
          false,
        ),
      )
      .filter((s) => smallFits(s, []));
    const near = [...candidates].sort((p, q) => dist(p, spawn) - dist(q, spawn));
    const first = near.find((s) => dist(s, spawn) - reachOf(s) <= 5);
    if (!first) throw new GenError('no small lake near the spawn');
    smalls.push(first);
    const second = candidates.find(
      (s) =>
        smallFits(s, smalls) &&
        angleGap(
          Math.atan2(s.z - big.z, s.x - big.x),
          Math.atan2(first.z - big.z, first.x - big.x),
        ) >
          Math.PI * 0.45,
    );
    if (!second) throw new GenError('no room for the second small lake');
    smalls.push(second);
  }
  const shapes = [big, ...smalls];

  // Carve the lakes, their shores and the spawn down to the floor.
  const lakeOf = new Int8Array(grid.flags.length).fill(-1);
  for (const i of tiles) {
    const c = centre(i);
    shapes.forEach((s, k) => {
      if (inShape(s, c.x, c.z, 1.2)) levels[i] = 0;
      if (inShape(s, c.x, c.z)) lakeOf[i] = k;
    });
    if (dist(c, spawn) <= 2.6) levels[i] = 0;
  }
  // A lake tile must not touch the glass: the elf could not slide around it.
  for (const i of tiles) {
    const c = centre(i);
    if ((lakeOf[i] ?? -1) >= 0 && Math.hypot(c.x, c.z) > radius - 1.2) {
      throw new GenError('lake reaches the glass');
    }
  }

  // Paths from the spawn to a shore point of each lake, around the ice.
  const shorePoint = (s: LakeShape, turn = 0): Point => {
    const a = Math.atan2(spawn.z - s.z, spawn.x - s.x) + turn;
    for (let d = s.r * 0.8; d < s.r * 2; d += 0.25) {
      const p = polar(s, a, d);
      const i = grid.worldToIndex(p.x, p.z);
      if (i >= 0 && (lakeOf[i] ?? -1) < 0 && !inShape(s, p.x, p.z, 0.4)) return p;
    }
    throw new GenError('no shore point');
  };
  const shores = shapes.map((s) => shorePoint(s));
  // A path half way around the big lake too, so there are paths away from the spawn.
  const farShore = shorePoint(big, Math.PI);
  const iceCost = (i: number): number => ((lakeOf[i] ?? -1) >= 0 ? ICE_PATH_COST : 0);
  const roadTiles = new Set<number>();
  const routes: [Point, Point][] = [
    [spawn, shores[0] as Point],
    [spawn, shores[1] as Point],
    [spawn, shores[2] as Point],
    [shores[1] as Point, shores[2] as Point],
    [shores[0] as Point, farShore],
  ];
  for (const [from, to] of routes) {
    for (const i of cheapestPath(grid, levels, from, to, iceCost)) {
      levels[i] = 0;
      if ((lakeOf[i] ?? -1) < 0 && dist(centre(i), spawn) > 1.4) roadTiles.add(i);
    }
  }
  relax(grid, levels);
  for (const i of tiles) {
    const floor = levels[i] === 0;
    grid.setFlag(i, TileFlag.Walkable, floor);
    grid.setFlag(i, TileFlag.Blocked, !floor);
    grid.setFlag(i, TileFlag.Road, floor && roadTiles.has(i));
    const ice = floor && (lakeOf[i] ?? -1) >= 0;
    grid.setFlag(i, TileFlag.Ice, ice);
    grid.setFlag(i, TileFlag.Slippery, ice);
  }
  const lakes: Lake[] = shapes.map((s, k) => ({
    x: s.x,
    z: s.z,
    r: s.r,
    tiles: tiles.filter((i) => lakeOf[i] === k && grid.has(i, TileFlag.Ice)),
  }));

  // How far a point is from the nearest tile that is not ice (inside a lake it is > 0).
  const iceDepth = (p: Point): number => {
    let best = Infinity;
    const t = grid.worldToTile(p.x, p.z);
    if (!t || !grid.has(grid.idx(t.x, t.z), TileFlag.Ice)) return 0;
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = t.x + dx;
        const z = t.z + dz;
        if (grid.inGlobe(x, z) && grid.has(grid.idx(x, z), TileFlag.Ice)) continue;
        const c = grid.tileCenter(x, z);
        // Distance to the edge of that square tile.
        const nx = Math.max(0, Math.abs(p.x - c.x) - 0.5);
        const nz = Math.max(0, Math.abs(p.z - c.z) - 0.5);
        best = Math.min(best, Math.hypot(nx, nz));
      }
    }
    return best;
  };

  // Goals: three ice blocks in the small lakes, the star and the letter on the big one.
  const goal = rng.fork('goal-sites');
  const colors = fixed ? [...BLOCK_COLORS] : goal.shuffle([...BLOCK_COLORS]);
  const blocks: IceBlock[] = [];
  const [nearLake, farLake] = smalls as [LakeShape, LakeShape];
  const axis = fixed ? 0 : goal.range(0, Math.PI);
  for (const s of [-1, 1]) {
    const p = polar(nearLake, axis, (s * LAKES.blockSpacing) / 2);
    blocks.push({ ...p, r: LAKES.blockRadius, color: colors[blocks.length] ?? 'red', lake: 1 });
  }
  blocks.push({
    x: farLake.x,
    z: farLake.z,
    r: LAKES.blockRadius,
    color: colors[2] ?? 'green',
    lake: 2,
  });
  const blockSpots = [1, 2].flatMap((k) =>
    (lakes[k] as Lake).tiles
      .map((i) => ({ ...centre(i), lake: k }))
      .filter((c) => iceDepth(c) >= LAKES.blockRadius + 0.2),
  );
  for (const b of blocks) {
    if (iceDepth(b) < b.r + 0.2) throw new GenError('block too close to the shore');
  }

  const starRot = fixed ? -Math.PI / 2 : goal.range(0, Math.PI * 2);
  const starPoints = Array.from({ length: 5 }, (_, k) =>
    polar(big, starRot + (k / 5) * Math.PI * 2, LAKES.starRadius),
  );
  if (starPoints.some((p) => iceDepth(p) < 0.6)) throw new GenError('star leaves the ice');

  const limit = radius - 0.5 - ELF;
  const letterTiles = (lakes[0] as Lake).tiles.filter((i) => {
    const c = centre(i);
    return iceDepth(c) >= 0.6 && Math.hypot(c.x, c.z) < limit;
  });
  if (letterTiles.length < 12) throw new GenError('big lake too small for the letter');
  // The letter starts on the far side of the lake from the spawn.
  const far = [...letterTiles].sort(
    (p, q) => dist(centre(q), spawn) - dist(centre(p), spawn) || p - q,
  )[0] as number;
  const letter = centre(far);

  // The shelter stands behind the spawn, its open side towards the lake; the fire beside it.
  const away = Math.atan2(spawn.z - big.z, spawn.x - big.x);
  const shelterAt = polar(spawn, away, LAKES.shelterBack);
  const shelter: Facing = { ...shelterAt, rotY: facingTowards(shelterAt, big) };
  const fire = polar(spawn, away + Math.PI / 2, LAKES.fireSide);

  const obstacles: Obstacle[] = [];
  // The block itself is the obstacle: the goal moves and removes it.
  for (const b of blocks) obstacles.push(b);
  for (const s of [-1, 1]) {
    const c = Math.cos(shelter.rotY);
    const sn = Math.sin(shelter.rotY);
    const hw = s * LAKES.shelterHalfWidth;
    obstacles.push({ x: shelter.x + hw * c, z: shelter.z - hw * sn, r: LAKES.shelterRadius });
  }
  obstacles.push({ ...fire, r: LAKES.fireRadius });

  const protectedTiles = new Set<number>();
  const protect = (p: Point): void => {
    const i = grid.worldToIndex(p.x, p.z);
    if (i >= 0) protectedTiles.add(i);
  };
  protect(spawn);
  for (const p of starPoints) protect(p);
  protect(big);
  for (const s of shores) protect(s);
  protect(farShore);

  const draft: Draft = {
    seed,
    grid,
    levels,
    spawn,
    rocks: [],
    obstacles,
    protectedTiles,
    trees: [],
    props: [],
    lakes: {
      lakes,
      blocks,
      blockSpots,
      star: { x: big.x, z: big.z, r: LAKES.starRadius, points: starPoints },
      letterTiles,
      letter,
      shelter,
      fire,
    },
    decor: new Set(),
  };
  draft.rocks = placeRocks(draft, createRng(seed).fork('rocks'));
  for (const r of draft.rocks) obstacles.push({ x: r.x, z: r.z, r: r.r });
  placeTrees(draft, rng.fork('trees'));
  placeProps(draft, rng.fork('props'), big);
  return draft;
}

/** Heading whose local +z points from `from` towards `to`. */
function facingTowards(from: Point, to: Point): number {
  return facingCentre(from.x - to.x, from.z - to.z);
}

/** Rock outcrops on the snow (trukdis #2 hangs icicles under them): at least two, open floor around. */
function placeRocks(d: Draft, rng: Rng): Rock[] {
  const { grid } = d;
  const floorAround = (x: number, z: number, r: number): boolean => {
    const t = grid.worldToTile(x, z);
    if (!t) return false;
    const reach = r + ROCK_FLOOR;
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const c = grid.tileCenter(t.x + dx, t.z + dz);
        const nx = Math.max(c.x - 0.5, Math.min(x, c.x + 0.5)) - x;
        const nz = Math.max(c.z - 0.5, Math.min(z, c.z + 0.5)) - z;
        if (nx * nx + nz * nz >= reach * reach) continue;
        if (!grid.inGlobe(t.x + dx, t.z + dz)) return false;
        if (!grid.has(grid.idx(t.x + dx, t.z + dz), TileFlag.Walkable)) return false;
      }
    }
    return true;
  };
  const keep: Point[] = [
    ...[...d.protectedTiles].map((i) => {
      const p = grid.pos(i);
      return grid.tileCenter(p.x, p.z);
    }),
    ...d.lakes.blocks,
  ];
  const foot = grid.indices(
    (i) =>
      grid.has(i, TileFlag.Walkable) && !grid.has(i, TileFlag.Ice) && !grid.has(i, TileFlag.Road),
  );
  const rocks: Rock[] = [];
  for (let n = 0; n < 300 && rocks.length < 3 && foot.length > 0; n++) {
    const p = grid.pos(rng.pick(foot));
    const c = grid.tileCenter(p.x, p.z);
    const r = rng.range(0.8, 1.0);
    const x = c.x + rng.range(-0.25, 0.25);
    const z = c.z + rng.range(-0.25, 0.25);
    const h = rng.range(1.3, 1.8);
    const rotY = rng.range(0, Math.PI * 2);
    if (Math.hypot(x, z) > grid.radius - 1.1 - r) continue;
    if (!floorAround(x, z, r) || nearRoad(grid, x, z, r - 0.4)) continue;
    // Not on the ice and not right at its edge: the lakes stay open for sliding.
    if (iceWithin(grid, x, z, r + 0.6)) continue;
    if (!keep.every((k) => dist(k, { x, z }) >= r + 1.2)) continue;
    if (!rocks.every((o) => dist(o, { x, z }) >= o.r + r + 1.2)) continue;
    if (!d.obstacles.every((o) => dist(o, { x, z }) >= o.r + r + 0.6)) continue;
    rocks.push({ x, z, r, h, rotY });
  }
  if (rocks.length < MIN_ROCKS) throw new GenError('no room for two rocks');
  return rocks;
}

function iceWithin(grid: TileGrid, x: number, z: number, r: number): boolean {
  const t = grid.worldToTile(x, z);
  if (!t) return false;
  const k = Math.ceil(r) + 1;
  for (let dz = -k; dz <= k; dz++) {
    for (let dx = -k; dx <= k; dx++) {
      if (!grid.inGlobe(t.x + dx, t.z + dz)) continue;
      if (!grid.has(grid.idx(t.x + dx, t.z + dz), TileFlag.Ice)) continue;
      const c = grid.tileCenter(t.x + dx, t.z + dz);
      const nx = Math.max(0, Math.abs(x - c.x) - 0.5);
      const nz = Math.max(0, Math.abs(z - c.z) - 0.5);
      if (Math.hypot(nx, nz) < r) return true;
    }
  }
  return false;
}

/** Firs on the hills along the glass, a few more at the foot of them. */
function placeTrees(d: Draft, rng: Rng): void {
  const { grid, levels } = d;
  const keep: Point[] = [d.spawn, d.lakes.shelter, d.lakes.fire];
  for (const i of grid.indices()) {
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    if ((levels[i] ?? 0) > 0) {
      const n = rng.chance(0.3) ? 2 : rng.chance(0.75) ? 1 : 0;
      for (let k = 0; k < n; k++) {
        d.trees.push({
          x: c.x + rng.range(-0.35, 0.35),
          z: c.z + rng.range(-0.35, 0.35),
          variant: (k === 0 ? rng.int(0, 1) : 2) as FirVariant,
          scale: k === 0 ? rng.range(0.85, 1.25) : rng.range(0.7, 1),
          rotY: rng.range(0, Math.PI * 2),
        });
      }
      continue;
    }
    if (grid.has(i, TileFlag.Road) || grid.has(i, TileFlag.Ice) || d.protectedTiles.has(i)) {
      continue;
    }
    if (Math.hypot(c.x, c.z) < grid.radius - 3.2 || !rng.chance(0.3)) continue;
    const x = c.x + rng.range(-0.3, 0.3);
    const z = c.z + rng.range(-0.3, 0.3);
    if (keep.some((k) => dist(k, { x, z }) < 2.2)) continue;
    if (nearRoad(grid, x, z, 0.9) || iceWithin(grid, x, z, 1.2)) continue;
    if (!d.obstacles.every((o) => dist(o, { x, z }) >= o.r + 0.6)) continue;
    const scale = rng.range(0.75, 1.1);
    d.trees.push({ x, z, variant: rng.int(0, 2) as FirVariant, scale, rotY: rng.range(0, 6.28) });
    const o = { x, z, r: 0.42 * scale };
    d.obstacles.push(o);
    d.decor.add(o);
  }
}

/** Reeds along the shores, a boat frozen at the big lake's edge, logs by the fire, stumps. */
function placeProps(d: Draft, rng: Rng, big: Point): void {
  const { grid } = d;
  const shore = grid.indices((i) => {
    if (!grid.has(i, TileFlag.Walkable) || grid.has(i, TileFlag.Ice)) return false;
    if (grid.has(i, TileFlag.Road) || d.protectedTiles.has(i)) return false;
    const p = grid.pos(i);
    return [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(
      ([dx, dz]) =>
        grid.inGlobe(p.x + (dx ?? 0), p.z + (dz ?? 0)) &&
        grid.has(grid.idx(p.x + (dx ?? 0), p.z + (dz ?? 0)), TileFlag.Ice),
    );
  });
  for (const i of shore) {
    if (!rng.chance(0.28)) continue;
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    const x = c.x + rng.range(-0.3, 0.3);
    const z = c.z + rng.range(-0.3, 0.3);
    if (dist(d.spawn, { x, z }) < 2) continue;
    // Reeds are soft: the elf walks through them, so they are no obstacle.
    d.props.push({
      kind: 'reeds',
      x,
      z,
      rotY: rng.range(0, Math.PI * 2),
      scale: rng.range(0.8, 1.2),
    });
  }

  // One rowing boat frozen in at the far shore of the big lake.
  const boatSpots = shore.filter((i) => {
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    return dist(c, d.spawn) > 5 && dist(c, big) < 7.5 && !nearRoad(grid, c.x, c.z, 0.6);
  });
  if (boatSpots.length > 0) {
    const p = grid.pos(rng.pick(boatSpots));
    const c = grid.tileCenter(p.x, p.z);
    if (d.obstacles.every((o) => dist(o, c) >= o.r + 1.1)) {
      // Lying along the shore: its side towards the lake.
      const rotY = facingTowards(c, big) + Math.PI / 2;
      d.props.push({ kind: 'boat', x: c.x, z: c.z, rotY, scale: 1 });
      const o = { x: c.x, z: c.z, r: 0.6 };
      d.obstacles.push(o);
      d.decor.add(o);
    }
  }

  // Firewood stacked by the fire.
  const away = Math.atan2(d.lakes.fire.z - d.spawn.z, d.lakes.fire.x - d.spawn.x);
  const logs = polar(d.lakes.fire, away, 0.9);
  d.props.push({ kind: 'logs', ...logs, rotY: away, scale: 0.9 });
  const lo = { ...logs, r: 0.4 };
  d.obstacles.push(lo);
  d.decor.add(lo);

  let placed = 0;
  const floor = grid.indices(
    (t) => grid.has(t, TileFlag.Walkable) && !grid.has(t, TileFlag.Ice) && !d.protectedTiles.has(t),
  );
  for (let n = 0; n < 60 && placed < 6; n++) {
    const p = grid.pos(rng.pick(floor));
    const c = grid.tileCenter(p.x, p.z);
    const x = c.x + rng.range(-0.3, 0.3);
    const z = c.z + rng.range(-0.3, 0.3);
    if (dist(d.spawn, { x, z }) < 3.5 || nearRoad(grid, x, z, 0.6)) continue;
    if (iceWithin(grid, x, z, 1.1)) continue;
    if (!d.obstacles.every((o) => dist(o, { x, z }) >= o.r + 0.9)) continue;
    const kind = rng.chance(0.5) ? 'stump' : 'boulder';
    const scale = rng.range(0.8, 1.15);
    d.props.push({ kind, x, z, rotY: rng.range(0, Math.PI * 2), scale });
    const o = { x, z, r: (kind === 'stump' ? 0.3 : 0.45) * scale };
    d.obstacles.push(o);
    d.decor.add(o);
    placed++;
  }
}

/**
 * Flood fill from the spawn: every star point, every ice tile the letter can blow to and a hit
 * on every block (with a straight run-up) must be reachable.
 */
export function validateLakes(d: Pick<Draft, 'grid' | 'obstacles' | 'spawn' | 'lakes'>): boolean {
  const { grid, lakes } = d;
  const passable = passableMask(grid, d.obstacles);
  const reach = reachable(grid, passable, d.spawn);
  if (!reach[grid.worldToIndex(d.spawn.x, d.spawn.z)]) return false;
  if (!lakes.star.points.every((p) => canReach(grid, reach, p, 0.6))) return false;
  if (!lakes.letterTiles.every((i) => reach[i] === 1)) return false;
  return lakes.blocks.every((b) => runUpFrom(b, (p) => onRunUpFloor(grid, reach, p)) !== null);
}

function onRunUpFloor(grid: TileGrid, reach: Uint8Array, p: Point): boolean {
  return reach[grid.worldToIndex(p.x, p.z)] === 1 && Math.hypot(p.x, p.z) < grid.radius - 0.5 - ELF;
}

/** Reachable floor for a run-up, with the moving block excluded from `obstacles`. */
export function blockRunUpFloor(
  grid: TileGrid,
  obstacles: readonly Obstacle[],
  spawn: Point,
): (p: Point) => boolean {
  const reach = reachable(grid, passableMask(grid, obstacles), spawn);
  return (p) => onRunUpFloor(grid, reach, p);
}

/** Finds a straight run-up direction. `clear` checks live hazards all the way to contact. */
export function runUpFrom(
  b: Point & { r: number },
  open: (p: Point) => boolean,
  clear?: (p: Point) => boolean,
): number | null {
  const contact = b.r + ELF;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    let ok = true;
    for (let s = 0.15; s <= LAKES.runUp && ok; s += 0.25) {
      ok = open(polar(b, a, contact + s));
    }
    if (clear) {
      for (let i = 0; i <= 20 && ok; i++) {
        ok = clear(polar(b, a, contact + (LAKES.runUp * i) / 20));
      }
    }
    if (ok) return a;
  }
  return null;
}

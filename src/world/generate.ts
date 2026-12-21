import { createRng, type Rng } from '../core/rng';
import { canReach, passableMask, reachable } from '../nav/reach';
import { FALLBACK_LAYOUT } from './fallback';
import { TileFlag, TileGrid } from './grid';
import { fbm } from './noise';
import {
  angleGap,
  cheapestPath,
  chokepointToward,
  clamp,
  clearDecor,
  type DecorDraft,
  dist,
  firstValid,
  GenError,
  nearRoad,
  relax,
  smoothstep,
  validOrCleared,
} from './shared';
import {
  BELL_GROVE,
  facingCentre,
  GLADE,
  place,
  REINDEER_PEN,
  SITE_DISTANCE,
  VILLAGE,
} from './templates';
import type {
  Facing,
  FirVariant,
  Glade,
  GoalSites,
  House,
  Obstacle,
  Point,
  PropSpawn,
  Rock,
  WorldData,
} from './types';

/** Height of one terrace level, metres (PLAN §3.7). */
export const TERRACE_STEP = 0.5;
const DEFAULT_RADIUS = 12;
/** The elf always starts on the plaza, south of the tree. */
export const SPAWN: Point = { x: 0, z: 2 };
/** How close the elf must get to use something (also the validation radius). */
const REACH_RADIUS = 1.2;
/** From this far the elf could still deliver at a door (REACH of src/goals/kinds.ts), and a bit. */
const LONE_REACH = 1.5;
/** Open ground from the middle of a glade spruce to anything else that is solid. */
const GLADE_GAP = 1.3;

export type GenStage =
  'heightmap' | 'terraces' | 'biomes' | 'pois' | 'roads' | 'goals' | 'props' | 'rules' | 'validate';

export interface WorldGenOptions {
  seed: number;
  radius?: number;
  terraceLevels?: number;
}

/** The world while it is being built; hooks may change anything before `validate`. */
export interface WorldDraft extends DecorDraft {
  seed: number;
  grid: TileGrid;
  levels: Uint8Array;
  /** Forest density 0..1 per tile. */
  forest: Float32Array;
  spawn: Point;
  tree: Point;
  houses: House[];
  rocks: Rock[];
  protectedTiles: Set<number>;
  sites: GoalSites;
  /** Tiles of the glade, the lone house's yard and the forest wall around it. */
  gladeTiles: GladeTiles;
}

interface GladeTiles {
  /** Ground kept clear of trees, rocks, props and presents. */
  open: Set<number>;
  /** The picture the puzzle's camera needs: no tree stands here, in front of the spruces. */
  view: Set<number>;
  /** The forest wall that leaves the barrier as the only way in. */
  wall: Set<number>;
}

export interface WorldGenHook {
  ruleId: string;
  stage: 'rules';
  apply(draft: WorldDraft, rng: Rng): void;
}

/** Fixed parameters of the hand-made layout (src/world/fallback.ts); no noise, no seed. */
export interface FixedLayout {
  groveAngle: number;
  penAngle: number;
  /** The first is the lone house behind the glade. */
  houseAngles: [number, number, number];
}

/** Collision radius of the solid props (their model's footprint). */
const PROP_RADIUS = { hay: 0.4, logs: 0.4, sled: 0.35 } as const;

/**
 * Seed -> globe (PLAN §3.7): procedural terraces, biomes and forest around hand-authored village,
 * bell grove and reindeer pen templates. Never throws: failed seeds retry with seed + 1 up to
 * MAX_ATTEMPTS times, then the hand-made layout is used.
 */
export function generateWorld(
  opts: WorldGenOptions,
  hooks: readonly WorldGenHook[] = [],
): WorldData {
  const radius = opts.radius ?? DEFAULT_RADIUS;
  const generated = firstValid(opts.seed, 'World', (seed) => {
    const draft = buildDraft(seed, radius, opts.terraceLevels ?? 4, null);
    applyHooks(draft, hooks);
    return validOrCleared(draft, validate) ? finish(draft, opts.seed, false) : null;
  });
  return generated ?? fixedWorld(opts.seed, radius);
}

/** The hand-made layout: same templates, fixed angles, a plain ring of wooded hills. */
export function fixedWorld(seed: number, radius = DEFAULT_RADIUS): WorldData {
  let draft: WorldDraft;
  try {
    draft = buildDraft(0x5afe, radius, 3, FALLBACK_LAYOUT);
  } catch (err) {
    // Too small a globe for the templates: the hand-made layout at the size it was made for.
    if (radius === DEFAULT_RADIUS || !(err instanceof GenError)) throw err;
    draft = buildDraft(0x5afe, DEFAULT_RADIUS, 3, FALLBACK_LAYOUT);
  }
  if (!validate(draft)) clearDecor(draft);
  return finish(draft, seed, true);
}

function finish(d: WorldDraft, seed: number, fallback: boolean): WorldData {
  return {
    seed,
    theme: 'forest',
    grid: d.grid,
    levels: d.levels,
    spawn: d.spawn,
    tree: d.tree,
    houses: d.houses,
    rocks: d.rocks,
    obstacles: d.obstacles,
    protectedTiles: d.protectedTiles,
    trees: d.trees,
    props: d.props,
    sites: d.sites,
    lakes: null,
    bridges: null,
    cave: null,
    overhangs: [],
    // Each house door: the presents goal needs every one of them.
    chokepoints: d.houses.map((h) => chokepointToward(d.grid, 'door', h.door, h, ['presents'])),
    laterFloor: [],
    heights: null,
    fallback,
  };
}

function applyHooks(draft: WorldDraft, hooks: readonly WorldGenHook[]): void {
  const base = createRng(draft.seed).fork('worldgen');
  for (const h of [...hooks].sort((a, b) => (a.ruleId < b.ruleId ? -1 : 1))) {
    h.apply(draft, base.fork(`rule:${h.ruleId}`));
  }
}

// --------------------------------------------------------------------------- stages

function buildDraft(
  seed: number,
  radius: number,
  levelsMax: number,
  fixed: FixedLayout | null,
): WorldDraft {
  const rng = createRng(seed).fork('worldgen');
  const grid = new TileGrid(radius);
  const levels = new Uint8Array(grid.flags.length);
  const forest = new Float32Array(grid.flags.length);
  const tiles = grid.indices();
  const centre = (i: number): Point => {
    const p = grid.pos(i);
    return grid.tileCenter(p.x, p.z);
  };

  // heightmap + terraces: noise hills, rising towards the glass.
  const hs = rng.fork('heightmap').int(0, 0x7fffffff);
  for (const i of tiles) {
    const c = centre(i);
    const r = Math.hypot(c.x, c.z) / radius;
    const n = fixed ? 0.5 : fbm(hs, c.x * 0.19 + 50, c.z * 0.19 + 50);
    const h = smoothstep(0.66, 1.02, r) * 3.4 + (n - 0.5) * 2.4;
    levels[i] = clamp(Math.round(h), 0, levelsMax - 1);
  }
  relax(grid, levels);

  // biomes: forest density.
  const bs = rng.fork('biomes').int(0, 0x7fffffff);
  for (const i of tiles) {
    const c = centre(i);
    forest[i] = fixed
      ? 0.5 + 0.2 * Math.sin(c.x * 0.7) * Math.cos(c.z * 0.6)
      : fbm(bs, c.x * 0.23, c.z * 0.23);
  }

  // pois: village in the middle, two sites out in the forest, houses between them.
  const pois = rng.fork('pois');
  const groveAngle = fixed ? fixed.groveAngle : pois.range(0, Math.PI * 2);
  const penAngle = fixed ? fixed.penAngle : groveAngle + Math.PI + pois.range(-0.7, 0.7);
  const groveDist = fixed ? 7 : pois.range(SITE_DISTANCE.min, SITE_DISTANCE.max);
  const penDist = fixed ? 7 : pois.range(SITE_DISTANCE.min, SITE_DISTANCE.max);
  const grove = polarFacing(groveAngle, groveDist);
  const pen = polarFacing(penAngle, penDist);
  const houseAngles = fixed ? fixed.houseAngles : pickHouseAngles(pois, [groveAngle, penAngle]);
  // The lamps stand at ±45° from the glade's axis: two frame it, none stands in it.
  const villageRot = houseAngles[LONE_HOUSE];
  const variants = fixed ? [0, 1, 2] : pois.shuffle([0, 1, 2]);
  const houses: House[] = houseAngles.map((a, k) => {
    const d = k === LONE_HOUSE ? GLADE.houseDistance : VILLAGE.houseDistance;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const rotY = facingCentre(x, z);
    return {
      x,
      z,
      rotY,
      variant: variants[k] ?? 0,
      door: place({ x, z, rotY }, { x: 0, z: VILLAGE.doorDistance }),
    };
  });

  const glade = layGlade(houseAngles[LONE_HOUSE]);
  if (GLADE.houseDistance + 1.5 > radius) throw new GenError('no room for the lone house');

  // Carve the template footprints down to the floor.
  const carve = (p: Point, r: number): void => {
    for (const i of tiles) {
      const c = centre(i);
      if (Math.hypot(c.x - p.x, c.z - p.z) <= r) levels[i] = 0;
    }
  };
  carve({ x: 0, z: 0 }, VILLAGE.plazaRadius + 1.6);
  for (const h of houses) {
    carve(h, 2.2);
    carve(h.door, 1.2);
  }
  carve(grove, BELL_GROVE.clearing);
  carve(pen, REINDEER_PEN.clearing);

  // The glade is wide: its edges count as taken too.
  const gladeEdges = [-0.6, 0.6].map((d) => houseAngles[LONE_HOUSE] + d);
  const pond = pickPond(pois, fixed, [groveAngle, penAngle, ...houseAngles, ...gladeEdges]);
  if (pond) carve(pond, pond.r + 0.6);
  const gladeTiles = carveGlade(grid, levels, glade, houses[LONE_HOUSE]);

  // roads: cheapest paths from each place to the tree; plateaus on the way are cut through.
  const penGate = place(pen, { x: 0, z: REINDEER_PEN.radius + 1.1 });
  const groveFront = place(grove, { x: 0, z: BELL_GROVE.ringDistance + 0.4 });
  const targets = [...houses.map((h) => h.door), groveFront, penGate];
  for (const t of targets) {
    // Never through the forest wall, and around the glade's trees rather than under them.
    const path = cheapestPath(grid, levels, t, { x: 0, z: 0 }, (i) => {
      if (gladeTiles.wall.has(i)) return 1000;
      const c = centre(i);
      return glade.trees.some((o) => dist(o, c) < 1.1) ? 6 : 0;
    });
    for (const i of path) {
      levels[i] = 0;
      const c = centre(i);
      if (Math.hypot(c.x, c.z) > VILLAGE.plazaRadius) grid.setFlag(i, TileFlag.Road, true);
    }
  }
  relax(grid, levels);
  for (const i of tiles) {
    const c = centre(i);
    const floor = levels[i] === 0;
    grid.setFlag(i, TileFlag.Walkable, floor);
    grid.setFlag(i, TileFlag.Blocked, !floor);
    if (!floor) grid.setFlag(i, TileFlag.Road, false);
    if (Math.hypot(c.x, c.z) <= VILLAGE.plazaRadius) grid.setFlag(i, TileFlag.Plaza, true);
    if (pond && floor && Math.hypot(c.x - pond.x, c.z - pond.z) <= pond.r) {
      grid.setFlag(i, TileFlag.Ice, true);
    }
  }

  // goals: lamps, bells, stone, pen and where the presents lie.
  const obstacles: Obstacle[] = [{ x: 0, z: 0, r: VILLAGE.treeRadius }];
  const protectedTiles = new Set<number>();
  const protect = (p: Point): void => {
    const i = grid.worldToIndex(p.x, p.z);
    if (i >= 0) protectedTiles.add(i);
  };
  protect(SPAWN);
  for (const h of houses) {
    for (const s of [-1, 1]) {
      const c = place(h, { x: s * VILLAGE.houseHalfWidth, z: 0 });
      obstacles.push({ x: c.x, z: c.z, r: VILLAGE.houseRadius });
    }
    protect(h.door);
  }
  const lamps = VILLAGE.lamps.map(({ a, r }) => ({
    x: Math.cos(a + villageRot) * r,
    z: Math.sin(a + villageRot) * r,
  }));
  for (const l of lamps) obstacles.push({ x: l.x, z: l.z, r: 0.2 });

  const bells: Facing[] = BELL_GROVE.posts.map((p) => ({ ...place(grove, p), rotY: grove.rotY }));
  for (const b of bells) {
    obstacles.push({ x: b.x, z: b.z, r: 0.18 });
    protect(place(b, { x: 0, z: BELL_GROVE.ringDistance }));
  }
  const bellStone: Facing = { ...place(grove, BELL_GROVE.stone), rotY: grove.rotY };
  obstacles.push({ x: bellStone.x, z: bellStone.z, r: BELL_GROVE.stoneRadius });
  protect(place(bellStone, { x: 0, z: 1.1 }));

  const fences: PropSpawn[] = [];
  const segs = REINDEER_PEN.segments;
  for (let k = 0; k < segs; k++) {
    // Segment k centred at angle k * step from +z; the gate gap is around +z.
    const a = ((k + 0.5) / segs) * Math.PI * 2;
    const fromGate = Math.min(k + 0.5, segs - k - 0.5);
    if (fromGate < REINDEER_PEN.gate / 2) continue;
    const local = { x: Math.sin(a) * REINDEER_PEN.radius, z: Math.cos(a) * REINDEER_PEN.radius };
    const p = place(pen, local);
    fences.push({ kind: 'fence', x: p.x, z: p.z, rotY: pen.rotY + a, scale: 1 });
    obstacles.push({ x: p.x, z: p.z, r: 0.32 });
  }
  const reindeer: Facing = { x: pen.x, z: pen.z, rotY: pen.rotY };
  obstacles.push({ x: pen.x, z: pen.z, r: 0.55 });
  protect(penGate);
  // The elf walks round every spruce: the bell stone or a fence must not stand against one.
  for (const spot of [glade.centre, ...glade.trees]) {
    if (obstacles.some((o) => dist(o, spot) < o.r + GLADE_GAP)) {
      throw new GenError('the glade is crowded');
    }
  }
  for (const o of [...shutGlade(glade), glade.centre]) protect(o);

  // As if the way to the lone house were shut: no present ever lies or rolls behind it.
  const reach = reachable(grid, passableMask(grid, [...obstacles, ...shutGlade(glade)]), SPAWN);
  for (const i of gladeTiles.open) reach[i] = 0;
  const presentSpots = pickPresentSpots(grid, forest, reach, rng.fork('presents'), groveAngle, [
    ...houses,
    ...lamps,
    grove,
    pen,
    bellStone,
    ...(pond ? [pond] : []),
  ]);
  for (const p of presentSpots) protect(p);

  const sites: GoalSites = {
    lamps,
    presents: presentSpots.slice(0, 3),
    presentSpots,
    bells,
    bellStone,
    pen: { ...pen, radius: REINDEER_PEN.radius },
    reindeer,
    pond,
    glade,
  };

  // props: forest, rocks at the cliff feet, small things.
  const draft: WorldDraft = {
    seed,
    grid,
    levels,
    forest,
    spawn: { ...SPAWN },
    tree: { x: 0, z: 0 },
    houses,
    rocks: [],
    obstacles,
    protectedTiles,
    trees: [],
    props: [...fences],
    sites,
    gladeTiles,
    decor: new Set(),
  };
  draft.rocks = placeRocks(draft, createRng(seed).fork('rocks'));
  for (const r of draft.rocks) obstacles.push({ x: r.x, z: r.z, r: r.r });
  placeForest(draft, rng.fork('forest'), [grove, pen, ...(pond ? [pond] : [])]);
  placeProps(draft, rng.fork('props'), pen);
  return draft;
}

function polarFacing(a: number, d: number): Facing {
  const x = Math.cos(a) * d;
  const z = Math.sin(a) * d;
  return { x, z, rotY: facingCentre(x, z) };
}

/** Index of the house behind the glade in the house list. */
const LONE_HOUSE = 0;

/** The lone house first (its glade is the widest thing to fit), then two in the village. */
function pickHouseAngles(rng: Rng, siteAngles: readonly number[]): [number, number, number] {
  const candidates = rng.shuffle(Array.from({ length: 36 }, (_, k) => (k / 36) * Math.PI * 2));
  const clear = (a: number, others: readonly number[], gap: number): boolean =>
    others.every((o) => angleGap(a, o) >= gap);
  for (const lone of candidates) {
    if (!clear(lone, siteAngles, GLADE.siteSpacing)) continue;
    const near = candidates.filter(
      (a) => clear(a, siteAngles, VILLAGE.siteSpacing) && clear(a, [lone], GLADE.houseSpacing),
    );
    for (const a of near) {
      const b = near.find((o) => angleGap(a, o) >= VILLAGE.houseSpacing);
      if (b !== undefined) return [lone, a, b];
    }
  }
  throw new GenError('no room for three houses');
}

function layGlade(angle: number): Glade {
  const site = polarFacing(angle, GLADE.barrierDistance);
  const { half, step, r } = GLADE.barrier;
  const n = Math.round((half * 2) / step);
  return {
    ...site,
    house: LONE_HOUSE,
    barrier: Array.from({ length: n + 1 }, (_, k) => ({
      ...place(site, { x: -half + k * step, z: 0 }),
      r,
    })),
    trees: GLADE.trees.map((t) => ({ ...place(site, t), r: GLADE.treeRadius })),
    centre: place(site, GLADE.centre),
  };
}

/** What trukdis #15 adds: the shut way and its spruces. */
function shutGlade(glade: Glade): Obstacle[] {
  return [...glade.barrier, ...glade.trees];
}

/**
 * Levels the glade, the way in and the lone house's yard, and raises a wooded wall around the
 * yard, so the only way in leads over the barrier's line.
 */
function carveGlade(
  grid: TileGrid,
  levels: Uint8Array,
  glade: Glade,
  house: House | undefined,
): GladeTiles {
  if (!house) throw new GenError('no lone house');
  const open = new Set<number>();
  const wall = new Set<number>();
  const view = new Set<number>();
  const yard = new Set<number>();
  const c = Math.cos(glade.rotY);
  const s = Math.sin(glade.rotY);
  const tiles = grid.indices().map((i) => {
    const p = grid.pos(i);
    const w = grid.tileCenter(p.x, p.z);
    const dx = w.x - glade.x;
    const dz = w.z - glade.z;
    // Inverse of templates.place: the tile's centre in the glade's own frame.
    return { i, w, x: dx * c - dz * s, z: dx * s + dz * c };
  });
  for (const t of tiles) {
    const way = Math.abs(t.x) <= GLADE.wayHalf && t.z <= GLADE.wayFront && t.z >= -GLADE.wayBack;
    if (way || dist(t.w, house) <= 2.2 || dist(t.w, house.door) <= 1.2) yard.add(t.i);
  }
  const yardTiles = tiles.filter((t) => yard.has(t.i));
  for (const t of tiles) {
    if (yard.has(t.i)) {
      open.add(t.i);
      continue;
    }
    if (Math.abs(t.x) <= 5.2 && t.z > 0.45 && t.z <= 4.8) view.add(t.i);
    if (t.z <= 0.45 && yardTiles.some((y) => dist(y.w, t.w) < 1.6)) wall.add(t.i);
    else if (
      dist(t.w, glade.centre) <= GLADE.clearing ||
      glade.trees.some((o) => dist(o, t.w) <= GLADE.treeClearing)
    ) {
      open.add(t.i);
    }
  }
  for (const i of open) levels[i] = 0;
  for (const i of wall) levels[i] = Math.max(1, levels[i] ?? 0);
  return { open, wall, view };
}

function pickPond(
  rng: Rng,
  fixed: FixedLayout | null,
  used: readonly number[],
): (Point & { r: number }) | null {
  const angles = Array.from({ length: 24 }, (_, k) => (k / 24) * Math.PI * 2);
  let best = -1;
  let bestGap = 0;
  for (const a of angles) {
    const gap = Math.min(...used.map((u) => angleGap(a, u)));
    if (gap > bestGap) {
      bestGap = gap;
      best = a;
    }
  }
  if (best < 0 || bestGap < 0.55) return null;
  const d = fixed ? 7 : rng.range(6.4, 7.4);
  return { x: Math.cos(best) * d, z: Math.sin(best) * d, r: fixed ? 1.5 : rng.range(1.3, 1.8) };
}

/** Three present hiding places, one per third of the globe, near the trees; plus spares. */
function pickPresentSpots(
  grid: TileGrid,
  forest: Float32Array,
  reach: Uint8Array,
  rng: Rng,
  offset: number,
  avoid: readonly Point[],
): Point[] {
  const candidates = grid
    .indices((i) => reach[i] === 1 && !grid.has(i, TileFlag.Road))
    .map((i) => {
      const p = grid.pos(i);
      return { i, ...grid.tileCenter(p.x, p.z) };
    })
    .filter((c) => {
      const r = Math.hypot(c.x, c.z);
      return r >= 4.4 && r <= grid.radius - 1.6 && avoid.every((a) => dist(a, c) >= 2.2);
    });
  if (candidates.length < 6) throw new GenError('no room for presents');
  const sector = (c: Point): number => {
    const a = (Math.atan2(c.z, c.x) - offset + Math.PI * 4) % (Math.PI * 2);
    return Math.floor(a / ((Math.PI * 2) / 3));
  };
  const score = (c: { i: number }): number => (forest[c.i] ?? 0) + rng.next() * 0.25;
  const scored = candidates.map((c) => ({ c, s: score(c) })).sort((a, b) => b.s - a.s);
  const out: Point[] = [];
  for (let s = 0; s < 3; s++) {
    const best = scored.find((e) => sector(e.c) === s);
    if (!best) throw new GenError('a third of the globe has no present spot');
    out.push({ x: best.c.x, z: best.c.z });
  }
  for (const e of scored) {
    if (out.length >= 9) break;
    if (out.every((o) => dist(o, e.c) >= 2.5)) out.push({ x: e.c.x, z: e.c.z });
  }
  return out;
}

function placeForest(d: WorldDraft, rng: Rng, clearings: readonly Point[]): void {
  const { grid, levels, forest } = d;
  const keep: Point[] = [
    ...d.houses,
    ...d.houses.map((h) => h.door),
    ...d.sites.lamps,
    ...d.sites.presentSpots,
    ...d.sites.bells,
    d.sites.bellStone,
    d.spawn,
  ];
  for (const i of grid.indices()) {
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    const level = levels[i] ?? 0;
    const r = Math.hypot(c.x, c.z);
    if (d.gladeTiles.wall.has(i)) {
      // The wall: trees close together, low enough to see the lone house over them.
      for (const side of [-1, 1]) {
        d.trees.push({
          x: c.x + side * rng.range(0.15, 0.3),
          z: c.z + rng.range(-0.3, 0.3),
          variant: rng.int(0, 1) as FirVariant,
          scale: rng.range(0.75, 0.95),
          rotY: rng.range(0, Math.PI * 2),
        });
      }
      continue;
    }
    if (d.gladeTiles.view.has(i)) continue;
    if (level > 0) {
      // Wooded plateaus: at least one fir per tile, sometimes a small one beside it.
      const n = rng.chance(0.35) ? 2 : rng.chance(0.85) ? 1 : 0;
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
    if (grid.has(i, TileFlag.Road) || grid.has(i, TileFlag.Ice) || d.protectedTiles.has(i))
      continue;
    if (d.gladeTiles.open.has(i)) continue;
    if (r < VILLAGE.plazaRadius + 1.2 || r > grid.radius - 0.8) continue;
    if ((forest[i] ?? 0) < 0.52 || !rng.chance(0.55)) continue;
    const x = c.x + rng.range(-0.3, 0.3);
    const z = c.z + rng.range(-0.3, 0.3);
    if (keep.some((k) => dist(k, { x, z }) < 2.1)) continue;
    if (clearings.some((k) => dist(k, { x, z }) < 3.1)) continue;
    if (nearRoad(grid, x, z, 0.9)) continue;
    if (!d.obstacles.every((o) => dist(o, { x, z }) >= o.r + 0.6)) continue;
    const scale = rng.range(0.75, 1.1);
    const variant = rng.int(0, 2) as FirVariant;
    d.trees.push({ x, z, variant, scale, rotY: rng.range(0, Math.PI * 2) });
    const o = { x, z, r: 0.42 * scale };
    d.obstacles.push(o);
    d.decor.add(o);
  }
}

const ROCK_CLEARANCE = 1.2;
/** Open floor around a rock: icicles hang 1.25 r out and a hit throws the elf ~0.7 m further. */
const ROCK_FLOOR = 1.9;
/** Trukdis #2 needs a few outcrops on every globe. */
const MIN_ROCKS = 2;

/** Rock outcrops at the feet of the cliffs, clear of roads and goal sites (trukdis #2 uses them). */
function placeRocks(d: WorldDraft, rng: Rng): Rock[] {
  const { grid } = d;
  const want = rng.int(3, 4);
  // Near a cliff, but with open floor all around: an icicle under any side can be walked to.
  /**
   * Visits the tiles a rock at (x, z) needs as open floor; false when the disc leaves the globe or
   * `visit` stops the scan. Runs for every candidate tile, so it allocates nothing.
   */
  const scanFloor = (x: number, z: number, r: number, visit: (i: number) => boolean): boolean => {
    const t = grid.worldToTile(x, z);
    if (!t) return false;
    const reach = (r + ROCK_FLOOR) * (r + ROCK_FLOOR);
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const cx = t.x + dx - grid.radius;
        const cz = t.z + dz - grid.radius;
        const nx = Math.max(cx - 0.5, Math.min(x, cx + 0.5)) - x;
        const nz = Math.max(cz - 0.5, Math.min(z, cz + 0.5)) - z;
        if (nx * nx + nz * nz >= reach) continue;
        if (!grid.inGlobe(t.x + dx, t.z + dz)) return false;
        if (!visit(grid.idx(t.x + dx, t.z + dz))) return false;
      }
    }
    return true;
  };
  /** Tiles a rock at (x, z) needs as open floor, or null when the disc leaves the globe. */
  const floorTiles = (x: number, z: number, r: number): number[] | null => {
    const out: number[] = [];
    return scanFloor(x, z, r, (i) => out.push(i) > 0) ? out : null;
  };
  const floorAround = (x: number, z: number, r: number): boolean =>
    scanFloor(x, z, r, (i) => grid.has(i, TileFlag.Walkable));
  const foot = grid.indices((i) => {
    if (!grid.has(i, TileFlag.Walkable) || grid.has(i, TileFlag.Road)) return false;
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    if (Math.hypot(c.x, c.z) < VILLAGE.plazaRadius + 1.5) return false;
    // The widest rock still needs open floor all around (small jitter keeps it inside the tile).
    return floorAround(c.x, c.z, 1.05 + 0.36);
  });
  const keep: Point[] = [
    ...[...d.protectedTiles].map((i) => {
      const p = grid.pos(i);
      return grid.tileCenter(p.x, p.z);
    }),
    ...d.sites.lamps,
    ...d.sites.bells,
    d.sites.bellStone,
    d.sites.pen,
  ];
  const rocks: Rock[] = [];
  const glade = [...d.gladeTiles.open].map((i) => {
    const p = grid.pos(i);
    return grid.tileCenter(p.x, p.z);
  });
  const fits = (x: number, z: number, r: number, loose: number): boolean =>
    glade.every((g) => dist(g, { x, z }) >= r + 0.7) &&
    !nearRoad(grid, x, z, r - 0.4 - loose) &&
    keep.every((k) => dist(k, { x, z }) >= r + 0.9 - loose) &&
    d.houses.every((hh) => dist(hh, { x, z }) >= r + 2.2) &&
    rocks.every((o) => dist(o, { x, z }) >= o.r + r + ROCK_CLEARANCE) &&
    dist(d.spawn, { x, z }) >= 2 + r &&
    d.obstacles.every((o) => dist(o, { x, z }) >= o.r + r + 0.5 - loose);
  for (let n = 0; n < 240 && rocks.length < want && foot.length > 0; n++) {
    // Second half of the attempts: a looser fit, so even a crowded globe gets its outcrops.
    const loose = n >= 120 ? 0.5 : 0;
    const i = rng.pick(foot);
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    const r = rng.range(0.8, 1.05);
    const h = rng.range(1.3, 1.8);
    const rotY = rng.range(0, Math.PI * 2);
    const x = c.x + rng.range(-0.25, 0.25);
    const z = c.z + rng.range(-0.25, 0.25);
    if (Math.hypot(x, z) > grid.radius - 1.1 - r) continue;
    if (!floorAround(x, z, r) || !fits(x, z, r, loose)) continue;
    rocks.push({ x, z, r, h, rotY });
  }
  // A crowded globe: cut the outcrop's clearing out of the plateau, so there are always at
  // least two rocks. The floor tile that needs the least cutting wins; ties go by tile order.
  while (rocks.length < MIN_ROCKS) {
    const r = 0.9;
    let best: { x: number; z: number; cut: number[] } | null = null;
    for (const i of grid.indices((t) => grid.has(t, TileFlag.Walkable))) {
      const p = grid.pos(i);
      const c = grid.tileCenter(p.x, p.z);
      if (Math.hypot(c.x, c.z) < VILLAGE.plazaRadius + 1.5) continue;
      if (grid.has(i, TileFlag.Road) || !fits(c.x, c.z, r, 0.5)) continue;
      const area = floorTiles(c.x, c.z, r);
      if (!area) continue;
      const cut = area.filter((t) => !grid.has(t, TileFlag.Walkable));
      if (cut.some((t) => d.protectedTiles.has(t) || d.gladeTiles.wall.has(t))) continue;
      if (!best || cut.length < best.cut.length) best = { x: c.x, z: c.z, cut };
    }
    if (!best) break;
    for (const t of best.cut) {
      d.levels[t] = 0;
      grid.setFlag(t, TileFlag.Walkable, true);
      grid.setFlag(t, TileFlag.Blocked, false);
    }
    rocks.push({
      x: best.x,
      z: best.z,
      r,
      h: rng.range(1.3, 1.8),
      rotY: rng.range(0, Math.PI * 2),
    });
  }
  return rocks;
}

function placeProps(d: WorldDraft, rng: Rng, pen: Facing): void {
  const hay = place(pen, REINDEER_PEN.hay);
  d.props.push({ kind: 'hay', x: hay.x, z: hay.z, rotY: pen.rotY + 0.4, scale: 1 });
  // Solid props: the elf walks around them, never through them.
  d.obstacles.push({ x: hay.x, z: hay.z, r: PROP_RADIUS.hay });
  // A snowman and a sled on the plaza edge, logs by a house: the village is lived in.
  const a = rng.range(0, Math.PI * 2);
  const snowman = { x: Math.cos(a) * 2.2, z: Math.sin(a) * 2.2 };
  if (dist(snowman, d.spawn) > 1.4 && d.sites.lamps.every((l) => dist(l, snowman) > 1.2)) {
    d.props.push({
      kind: 'snowman',
      ...snowman,
      rotY: facingCentre(snowman.x, snowman.z) + Math.PI,
      scale: 1,
    });
    d.obstacles.push({ ...snowman, r: 0.4 });
  }
  for (const h of d.houses) {
    const side = rng.chance(0.5) ? 1 : -1;
    const p = place(h, { x: side * 1.55, z: 0.2 });
    const kind = rng.pick(['logs', 'sled'] as const);
    d.props.push({ kind, ...p, rotY: h.rotY + rng.range(-0.3, 0.3), scale: 1 });
    // Decor: if it ever blocks a way, validation clears it (with its model) instead of the seed.
    const o = { ...p, r: PROP_RADIUS[kind] };
    d.obstacles.push(o);
    d.decor.add(o);
  }
  // Stumps and boulders at the forest edge, never on the way.
  const keep: Point[] = [...d.houses.map((h) => h.door), ...d.sites.presentSpots, ...d.sites.bells];
  let placed = 0;
  for (let n = 0; n < 60 && placed < 7; n++) {
    const i = rng.pick(d.grid.indices((t) => d.grid.has(t, TileFlag.Walkable)));
    const p = d.grid.pos(i);
    const c = d.grid.tileCenter(p.x, p.z);
    const x = c.x + rng.range(-0.3, 0.3);
    const z = c.z + rng.range(-0.3, 0.3);
    if (Math.hypot(x, z) < 4 || d.protectedTiles.has(i) || nearRoad(d.grid, x, z, 0.6)) continue;
    if (d.gladeTiles.open.has(i)) continue;
    if (keep.some((k) => dist(k, { x, z }) < 1.6)) continue;
    if (!d.obstacles.every((o) => dist(o, { x, z }) >= o.r + 0.9)) continue;
    const kind = rng.chance(0.55) ? 'stump' : 'boulder';
    const scale = rng.range(0.8, 1.15);
    d.props.push({ kind, x, z, rotY: rng.range(0, Math.PI * 2), scale });
    const o = { x, z, r: (kind === 'stump' ? 0.3 : 0.45) * scale };
    d.obstacles.push(o);
    d.decor.add(o);
    placed++;
  }
}

/**
 * Flood fill from the spawn: every goal place must be reachable and the plaza clear. With the
 * glade shut (trukdis #15) its spruces and everything but the lone house still are; that house
 * is not.
 */
export function validate(
  d: Pick<WorldDraft, 'grid' | 'obstacles' | 'spawn' | 'sites' | 'houses'>,
): boolean {
  const { grid, sites } = d;
  const passable = passableMask(grid, d.obstacles);
  const reach = reachable(grid, passable, d.spawn);
  if (!reach[grid.worldToIndex(d.spawn.x, d.spawn.z)]) return false;
  const { glade } = sites;
  const lone = d.houses[glade.house];
  const shut = reachable(grid, passableMask(grid, [...d.obstacles, ...shutGlade(glade)]), d.spawn);
  if (!lone || canReach(grid, shut, lone.door, LONE_REACH)) return false;
  const must: [Point, number][] = [
    ...d.houses.map((h): [Point, number] => [h.door, REACH_RADIUS]),
    ...sites.lamps.map((l): [Point, number] => [l, REACH_RADIUS]),
    ...sites.bells.map((b): [Point, number] => [
      place(b, { x: 0, z: BELL_GROVE.ringDistance }),
      REACH_RADIUS,
    ]),
    [place(sites.bellStone, { x: 0, z: 1.1 }), REACH_RADIUS],
    [place(sites.pen, { x: 0, z: REINDEER_PEN.radius + 1.1 }), REACH_RADIUS],
    ...sites.presentSpots.map((p): [Point, number] => [p, 0.6]),
  ];
  return (
    must.every(([p, r]) => canReach(grid, reach, p, r)) &&
    must.every(([p, r]) => p === lone.door || canReach(grid, shut, p, r)) &&
    // From beside each spruce, close enough to touch it.
    glade.trees.every((t) => canReach(grid, shut, t, t.r + 0.7))
  );
}

import { createRng } from '../core/rng';
import { TileFlag, TileGrid } from './grid';
import type { House, Obstacle, Rock, WorldData } from './types';

export type { Obstacle, Rock, WorldData } from './types';

const PLAZA_RADIUS = 2.5;

/**
 * The first, plain layout (before the generator, docs/PLAN.md §3.7): a flat round globe with a
 * plaza and tree in the middle and roads leading out to houses. No goal sites; kept for the
 * disruption tests that were written against it.
 */
export function createFlatWorld(seed: number, radius = 11): WorldData {
  const rng = createRng(seed).fork('worldgen');
  const grid = new TileGrid(radius);
  for (const i of grid.indices()) {
    grid.setFlag(i, TileFlag.Walkable, true);
    const { x, z } = grid.pos(i);
    const c = grid.tileCenter(x, z);
    if (Math.hypot(c.x, c.z) <= PLAZA_RADIUS) grid.setFlag(i, TileFlag.Plaza, true);
  }

  const houseCount = rng.int(3, 5);
  const offset = rng.range(0, Math.PI * 2);
  const houses: House[] = [];
  const protectedTiles = new Set<number>();
  for (let h = 0; h < houseCount; h++) {
    const angle = offset + (h / houseCount) * Math.PI * 2 + rng.range(-0.25, 0.25);
    const dist = radius - 3;
    const hx = Math.cos(angle) * dist;
    const hz = Math.sin(angle) * dist;
    const door = { x: Math.cos(angle) * (dist - 1.5), z: Math.sin(angle) * (dist - 1.5) };
    houses.push({ x: hx, z: hz, rotY: -angle + Math.PI / 2, variant: h % 3, door });
    for (let d = PLAZA_RADIUS; d <= dist - 1.5; d += 0.25) {
      const i = grid.worldToIndex(Math.cos(angle) * d, Math.sin(angle) * d);
      if (i >= 0) grid.setFlag(i, TileFlag.Road, true);
    }
    const doorTile = grid.worldToIndex(door.x, door.z);
    if (doorTile >= 0) protectedTiles.add(doorTile);
  }

  const spawn = { x: 0, z: 2 };
  const spawnIdx = grid.worldToIndex(spawn.x, spawn.z);
  if (spawnIdx >= 0) protectedTiles.add(spawnIdx);

  const rocks = placeRocks(seed, grid, houses, spawn, protectedTiles);
  const obstacles: Obstacle[] = [
    { x: 0, z: 0, r: 0.9 },
    ...houses.map((h) => ({ x: h.x, z: h.z, r: 1.2 })),
    ...rocks.map((r) => ({ x: r.x, z: r.z, r: r.r })),
  ];

  return {
    seed,
    theme: 'forest',
    grid,
    levels: new Uint8Array(grid.flags.length),
    spawn,
    tree: { x: 0, z: 0 },
    houses,
    rocks,
    obstacles,
    protectedTiles,
    trees: [],
    props: [],
    sites: null,
    lakes: null,
    bridges: null,
    cave: null,
    overhangs: [],
    chokepoints: [],
    laterFloor: [],
    heights: null,
    fallback: false,
  };
}

const ROCK_ATTEMPTS = 80;
/** Clear ground kept between a rock and roads, houses and other rocks, so the elf can pass. */
const ROCK_CLEARANCE = 1.2;
/** Gap between a rock and the edge of the elf's walkable disc. */
const ROCK_RIM_GAP = 1.1;

/**
 * Rocks sit off the roads near the rim. They use their own RNG fork so adding them kept every
 * seed's houses and roads unchanged.
 */
function placeRocks(
  seed: number,
  grid: TileGrid,
  houses: readonly { x: number; z: number }[],
  spawn: { x: number; z: number },
  protectedTiles: ReadonlySet<number>,
): Rock[] {
  const rng = createRng(seed).fork('rocks');
  const want = rng.int(3, 4);
  const roads = grid
    .indices((i) => grid.has(i, TileFlag.Road))
    .map((i) => {
      const p = grid.pos(i);
      return grid.tileCenter(p.x, p.z);
    });
  const keepClear = [...protectedTiles].map((i) => {
    const p = grid.pos(i);
    return grid.tileCenter(p.x, p.z);
  });
  const rocks: Rock[] = [];
  for (let n = 0; n < ROCK_ATTEMPTS && rocks.length < want; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const r = rng.range(0.8, 1.1);
    const h = rng.range(1.3, 1.8);
    const rotY = rng.range(0, Math.PI * 2);
    const dist = rng.range(PLAZA_RADIUS + 3, grid.radius - ROCK_RIM_GAP - r);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const far = (p: { x: number; z: number }, gap: number): boolean =>
      Math.hypot(p.x - x, p.z - z) >= r + gap;
    if (!roads.every((p) => far(p, ROCK_CLEARANCE))) continue;
    if (!keepClear.every((p) => far(p, ROCK_CLEARANCE + 0.5))) continue;
    if (!houses.every((p) => far(p, ROCK_CLEARANCE + 1.2))) continue;
    if (!rocks.every((o) => far(o, o.r + ROCK_CLEARANCE))) continue;
    if (!far(spawn, 2)) continue;
    rocks.push({ x, z, r, h, rotY });
  }
  return rocks;
}

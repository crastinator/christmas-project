import { createRng } from '../core/rng';
import { TileFlag, TileGrid } from './grid';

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

export interface WorldData {
  seed: number;
  grid: TileGrid;
  spawn: { x: number; z: number };
  tree: { x: number; z: number };
  houses: { x: number; z: number; rotY: number }[];
  rocks: Rock[];
  obstacles: Obstacle[];
  /** Tiles that rules must never cover or block (spawn, doorsteps). */
  protectedTiles: ReadonlySet<number>;
}

const PLAZA_RADIUS = 2.5;

/**
 * Temporary layout until the real generator (docs/PLAN.md §3.7): a flat round globe with a
 * plaza and tree in the middle and roads leading out to houses.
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
  const houses: WorldData['houses'] = [];
  const protectedTiles = new Set<number>();
  for (let h = 0; h < houseCount; h++) {
    const angle = offset + (h / houseCount) * Math.PI * 2 + rng.range(-0.25, 0.25);
    const dist = radius - 3;
    const hx = Math.cos(angle) * dist;
    const hz = Math.sin(angle) * dist;
    houses.push({ x: hx, z: hz, rotY: -angle + Math.PI / 2 });
    for (let d = PLAZA_RADIUS; d <= dist - 1.5; d += 0.25) {
      const i = grid.worldToIndex(Math.cos(angle) * d, Math.sin(angle) * d);
      if (i >= 0) grid.setFlag(i, TileFlag.Road, true);
    }
    const door = grid.worldToIndex(Math.cos(angle) * (dist - 1.5), Math.sin(angle) * (dist - 1.5));
    if (door >= 0) protectedTiles.add(door);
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

  return { seed, grid, spawn, tree: { x: 0, z: 0 }, houses, rocks, obstacles, protectedTiles };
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

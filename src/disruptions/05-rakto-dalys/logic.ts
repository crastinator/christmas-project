import type { Rng } from '../../core/rng';
import { canReach, passableMask, reachable } from '../../nav/reach';
import { TileFlag } from '../../world/grid';
import { bridgesReach, heightAt } from '../../world/height';
import type { Chokepoint, Obstacle, Point, WorldData } from '../../world/types';
import type { Claim } from '../claimed';

export const KEY_PARTS = 3;
export const KEY_REACH = 0.9;
/** How close to the unlock spot in front of the gate the elf must stand. */
export const UNLOCK_REACH = 0.8;
/** Seconds from turning the key to the way being clear: the leaves swing open first. */
export const UNLOCK_TIME = 1.4;
/** The unlock spot lies this far beyond the gate's footprint. */
const UNLOCK_STAND = 0.45;
const GOAL_REACH = 1.2;

export interface GateLayout {
  gate: Chokepoint & Obstacle;
  parts: Point[];
  /** Where the elf stands to unlock the gate: on the side he can reach with it closed. */
  unlock: Point;
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

function tileCentre(world: WorldData, i: number): Point {
  const p = world.grid.pos(i);
  return world.grid.tileCenter(p.x, p.z);
}

const at = (world: WorldData, p: Point): number => world.grid.worldToIndex(p.x, p.z);

/** A gate at a doorway or at a single necessary stop (e.g. a point of the lakes' pattern). */
function fallbackChokepoints(world: WorldData): Chokepoint[] {
  return world.houses.map((h) => {
    const len = distance(h, h.door) || 1;
    return {
      ...h.door,
      tile: at(world, h.door),
      dirX: (h.x - h.door.x) / len,
      dirZ: (h.z - h.door.z) / len,
      kind: 'door',
      guards: ['presents'],
    };
  });
}

function floorReach(
  world: WorldData,
  obstacles: readonly Obstacle[],
  repaired: boolean,
): Uint8Array {
  const { grid } = world;
  return world.heights
    ? bridgesReach(world, repaired, obstacles)
    : reachable(grid, passableMask(grid, obstacles), world.spawn);
}

/** Check the effect with the bridge mended: one unsolved goal must really sit beyond the gate. */
function blocksGoal(world: WorldData, gate: GateLayout['gate'], closed: Uint8Array): boolean {
  const { bridges, cave, grid, lakes } = world;
  const reach = (p: Point, radius = GOAL_REACH): boolean => canReach(grid, closed, p, radius);
  // The cave: the gate shuts the hall (table and spruce); a ramp gate would cut the climb itself.
  if (cave) return gate.kind === 'mouth' && !reach(cave.table) && !reach(cave.spruce);
  if (bridges) {
    if (gate.guards.includes('bridge') && !reach(bridges.bridgeShard, 0.9)) return true;
    if (gate.guards.includes('beacons') && bridges.beacons.some((b) => !reach(b))) return true;
    return (
      gate.guards.includes('letter') &&
      [bridges.letter, ...bridges.letterSpots].every((p) => !reach(p, 0.6))
    );
  }
  if (lakes && gate.kind === 'site') {
    return lakes.star.points.some((p) => distance(p, gate) < 0.01 && !reach(p, 0.6));
  }
  if (gate.kind !== 'door') return false;
  return world.houses.some((h) => distance(h.door, gate) < 0.01 && !reach(h.door, 1.35));
}

/** Parts lie on accessible snow away from the gate and from places needed by the goals. */
function keySpots(
  world: WorldData,
  gate: Point,
  reach: Uint8Array,
  rng: Rng,
  claim: (i: number) => Claim,
  beforeRepair: Uint8Array | undefined,
): Point[] {
  const { grid } = world;
  const candidates = rng.shuffle(
    grid
      .indices(
        (i) =>
          !!reach[i] &&
          !world.protectedTiles.has(i) &&
          !grid.has(i, TileFlag.Ice) &&
          !grid.has(i, TileFlag.Fragile),
      )
      .map((i) => ({
        point: tileCentre(world, i),
        claim: claim(i),
        beyondCamp: !beforeRepair?.[i],
      }))
      .filter(
        ({ point: p, claim }) =>
          claim < 2 &&
          Math.hypot(p.x, p.z) <= grid.radius - 1 &&
          distance(p, gate) >= 1.5 &&
          distance(p, world.spawn) >= 0.95,
      ),
  );
  const parts: Point[] = [];
  while (parts.length < KEY_PARTS) {
    let next: Point | undefined;
    let best = -Infinity;
    for (const { point, claim, beyondCamp } of candidates) {
      const spacing = Math.min(...parts.map((q) => distance(point, q)));
      if (spacing < (world.heights ? 1 : 1.4)) continue;
      // First put a key across the repaired bridge if possible, then prefer bare ground and spread
      // the parts out. A drift is still usable in a tight layout; a sign never is.
      const priority = Number(world.heights && parts.length === 0 && beyondCamp) * 2 - claim;
      const spread = world.heights ? Math.min(spacing, distance(point, world.spawn)) : 0;
      const score = priority + spread / (2 * grid.radius + 1);
      if (score > best) {
        best = score;
        next = point;
      }
    }
    if (!next) break;
    parts.push(next);
  }
  return parts;
}

/** A spot in front of the gate, on a tile the elf reaches with the gate still shut. */
function unlockSpot(world: WorldData, gate: GateLayout['gate'], reach: Uint8Array): Point | null {
  const level = world.heights ? heightAt(world, gate.x, gate.z) : 0;
  for (const extra of [0, 0.25, 0.5]) {
    for (const side of [-1, 1]) {
      const d = side * (gate.r + UNLOCK_STAND + extra);
      const p = { x: gate.x + gate.dirX * d, z: gate.z + gate.dirZ * d };
      if (world.heights) {
        const i = world.grid.worldToIndex(p.x, p.z);
        if (i < 0 || !reach[i]) continue;
        // A ramp gate is halfway between terrace levels. Stand on either reachable landing;
        // a bridge gate instead needs a spot on its own level, not on a nearby ledge.
        if (gate.kind !== 'ramp' && Math.abs(heightAt(world, p.x, p.z) - level) > 0.01) continue;
      } else if (!canReach(world.grid, reach, p, UNLOCK_REACH / 2)) {
        // Flat globes: a free tile centre close enough to stand on and still reach the lock.
        continue;
      }
      return p;
    }
  }
  return null;
}

/** Try alternate entrances rather than put a gate on the elf or hide a key behind it. */
export function layOutGate(
  world: WorldData,
  rng: Rng,
  avoid: Point = world.spawn,
  claim: (i: number) => Claim = () => 0,
): GateLayout | null {
  const candidates = world.chokepoints.length ? world.chokepoints : fallbackChokepoints(world);
  const ordered = rng.fork('gate').shuffle(candidates.filter((p) => p.guards.length > 0));
  if (world.heights) {
    ordered.sort(
      (a, b) =>
        Number(b.kind === 'bridge') - Number(a.kind === 'bridge') ||
        a.guards.length - b.guards.length,
    );
  }
  const beforeRepair = world.bridges ? floorReach(world, world.obstacles, false) : undefined;
  let best: { layout: GateLayout; rank: number } | null = null;
  for (const p of ordered) {
    // On a bridge the frame stands on the solid lip, not on a plank that can fall away.
    const inset = p.kind === 'bridge' ? 0.55 : 0;
    const gate = {
      ...p,
      x: p.x - p.dirX * inset,
      z: p.z - p.dirZ * inset,
      r: p.kind === 'door' ? 1.08 : p.kind === 'site' ? 0.4 : 0.59,
    };
    if (distance(gate, avoid) < gate.r + 0.4) continue;
    const obstacles = [...world.obstacles, gate];
    const closed = floorReach(world, obstacles, true);
    if (!blocksGoal(world, gate, closed)) continue;
    const shard = world.bridges?.bridgeShard;
    const canMend = !shard || canReach(world.grid, closed, shard, 0.9);
    const reachableKeys = canMend ? closed : floorReach(world, obstacles, false);
    const unlock = unlockSpot(world, gate, reachableKeys);
    if (!unlock) continue;
    const parts = keySpots(
      world,
      gate,
      reachableKeys,
      rng.fork(`parts:${gate.tile}`),
      claim,
      beforeRepair,
    );
    if (parts.length !== KEY_PARTS) continue;
    const drifted = parts.filter((q) => claim(at(world, q)) > 0).length;
    const confined = beforeRepair && parts.every((q) => beforeRepair[at(world, q)]);
    const rank = Number(!!confined) * (KEY_PARTS + 1) + drifted;
    if (rank === 0) return { gate, parts, unlock };
    if (!best || rank < best.rank) best = { layout: { gate, parts, unlock }, rank };
  }
  return best?.layout ?? null;
}

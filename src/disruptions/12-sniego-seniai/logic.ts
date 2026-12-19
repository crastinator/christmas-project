import type { Rng } from '../../core/rng';
import type { StringKey } from '../../i18n';
import { canReach, passableMask, reachable } from '../../nav/reach';
import { PLAYER_RADIUS } from '../../sim/simulation';
import { bridgesReach } from '../../world/height';
import type { Chokepoint, Obstacle, WorldData } from '../../world/types';

export const GUARDS = 2;
/** Wide enough that the elf cannot touch a star point (0.6 m) he stands on. */
export const GUARD_RADIUS = 0.45;
export const ASK_REACH = GUARD_RADIUS + PLAYER_RADIUS + 0.5;
/** Seconds the snowman takes to shuffle out of the way, and how far he goes. */
export const STEP_ASIDE_TIME = 0.8;
export const STEP_ASIDE = 1.1;
const SPAWN_CLEARANCE = 2.5;

export interface Riddle {
  question: StringKey;
  /** The right answer first; the order on the card is shuffled. */
  answers: readonly [StringKey, StringKey, StringKey];
}

export const RIDDLES: readonly Riddle[] = [
  {
    question: 'rules.trukdis12.q1',
    answers: ['rules.trukdis12.q1a', 'rules.trukdis12.q1b', 'rules.trukdis12.q1c'],
  },
  {
    question: 'rules.trukdis12.q2',
    answers: ['rules.trukdis12.q2a', 'rules.trukdis12.q2b', 'rules.trukdis12.q2c'],
  },
  {
    question: 'rules.trukdis12.q3',
    answers: ['rules.trukdis12.q3a', 'rules.trukdis12.q3b', 'rules.trukdis12.q3c'],
  },
  {
    question: 'rules.trukdis12.q4',
    answers: ['rules.trukdis12.q4a', 'rules.trukdis12.q4b', 'rules.trukdis12.q4c'],
  },
  {
    question: 'rules.trukdis12.q5',
    answers: ['rules.trukdis12.q5a', 'rules.trukdis12.q5b', 'rules.trukdis12.q5c'],
  },
  {
    question: 'rules.trukdis12.q6',
    answers: ['rules.trukdis12.q6a', 'rules.trukdis12.q6b', 'rules.trukdis12.q6c'],
  },
  {
    question: 'rules.trukdis12.q7',
    answers: ['rules.trukdis12.q7a', 'rules.trukdis12.q7b', 'rules.trukdis12.q7c'],
  },
  {
    question: 'rules.trukdis12.q8',
    answers: ['rules.trukdis12.q8a', 'rules.trukdis12.q8b', 'rules.trukdis12.q8c'],
  },
  {
    question: 'rules.trukdis12.q9',
    answers: ['rules.trukdis12.q9a', 'rules.trukdis12.q9b', 'rules.trukdis12.q9c'],
  },
  {
    question: 'rules.trukdis12.q10',
    answers: ['rules.trukdis12.q10a', 'rules.trukdis12.q10b', 'rules.trukdis12.q10c'],
  },
];

export interface Guard extends Obstacle {
  /** Unit direction he steps aside in, across the way through. */
  asideX: number;
  asideZ: number;
  /** Sim time he stepped aside, or null while he guards. */
  movedAt: number | null;
}

function floorReach(world: WorldData, obstacles: readonly Obstacle[]): Uint8Array {
  return world.heights
    ? bridgesReach(world, true, obstacles)
    : reachable(world.grid, passableMask(world.grid, obstacles), world.spawn);
}

/**
 * Snowmen on needed chokepoints (a star point, a doorway, a bridge or a ramp), away from the start.
 * Each must stay askable from the start with all of them standing, so the way is barred but never
 * shut for good.
 */
export function placeGuards(world: WorldData, rng: Rng): Guard[] {
  const candidates = rng.shuffle(
    world.chokepoints.filter(
      (c: Chokepoint) =>
        c.guards.length > 0 &&
        Math.hypot(c.x - world.spawn.x, c.z - world.spawn.z) >= SPAWN_CLEARANCE,
    ),
  );
  const guards: Guard[] = [];
  for (const c of candidates) {
    if (guards.length === GUARDS) break;
    if (guards.some((g) => Math.hypot(g.x - c.x, g.z - c.z) < 2)) continue;
    // Another curse's thing already stands there (e.g. #5's gate on the same chokepoint).
    if (world.obstacles.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < o.r + GUARD_RADIUS))
      continue;
    const guard: Guard = {
      x: c.x,
      z: c.z,
      r: GUARD_RADIUS,
      asideX: -c.dirZ,
      asideZ: c.dirX,
      movedAt: null,
    };
    const all = [...guards, guard];
    const reach = floorReach(world, [...world.obstacles, ...all]);
    if (all.every((g) => canReach(world.grid, reach, g, ASK_REACH))) guards.push(guard);
  }
  return guards;
}

/** A riddle and its answers in card order; `right` is the index of the right one. */
export interface Asked {
  riddle: Riddle;
  answers: StringKey[];
  right: number;
}

/** Riddles in a shuffled round; a wrong answer moves on, so the same one never comes twice in a row. */
export class RiddleBook {
  private order: Riddle[] = [];
  private last: Riddle | null = null;

  constructor(private readonly rng: Rng) {}

  next(): Asked {
    if (this.order.length === 0) {
      this.order = this.rng.shuffle([...RIDDLES]);
      // The new round must not start with the riddle that ended the last one.
      if (this.order.at(-1) === this.last) this.order.reverse();
    }
    const riddle = this.order.pop();
    if (!riddle) throw new Error('No riddles');
    this.last = riddle;
    const answers = this.rng.shuffle([...riddle.answers]);
    return { riddle, answers, right: answers.indexOf(riddle.answers[0]) };
  }
}

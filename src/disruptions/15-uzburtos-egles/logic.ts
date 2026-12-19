import type { Rng } from '../../core/rng';
import { canReach, passableMask, reachable } from '../../nav/reach';
import { bridgesReach } from '../../world/height';
import type { Chokepoint, Obstacle, Point, WorldData } from '../../world/types';

export const LIGHTS = 4;
/** The first round shows 2 trees; finishing a round of 5 unlocks the way. */
export const START_LENGTH = 2;
export const GOAL_LENGTH = 5;
/** Show: 0.5 s lead, then each tree lit 0.6 s with 0.25 s dark between. */
export const SHOW_LEAD = 30;
export const SHOW_ON = 36;
export const SHOW_GAP = 15;
/** After a right round the next, longer show starts 0.5 s later; after a mistake 1.5 s later. */
export const NEXT_PAUSE = 30;
export const WRONG_PAUSE = 90;
/** A touched tree answers with a 1/3 s flash. */
export const FLASH = 20;
export const TOUCH_REACH = 1.4;
/** The show starts when the elf comes this close to the barrier or a tree. */
export const WAKE_RADIUS = 3;
/** Trees are picked within this distance of the barrier. */
const NEAR_BARRIER = 10;
const SPACING = 1.5;
const SPAWN_CLEARANCE = 2.5;
const ON_SPOT = 0.6;

const BARRIER_RADIUS: Record<Chokepoint['kind'], number> = {
  door: 1.08,
  site: 0.45,
  bridge: 0.59,
  ramp: 0.59,
  mouth: 0.59,
};

export interface Grove {
  barrier: Obstacle;
  /** World trees (index into world.trees) and where they stand. */
  trees: (Point & { index: number })[];
}

function floorReach(world: WorldData, obstacles: readonly Obstacle[]): Uint8Array {
  return world.heights
    ? bridgesReach(world, true, obstacles)
    : reachable(world.grid, passableMask(world.grid, obstacles), world.spawn);
}

/**
 * A barrier on a needed chokepoint and LIGHTS spruces near it, every one touchable from the start
 * with the barrier shut, so the way is locked but the trees always open it. Null where no
 * chokepoint has enough trees by it (the globes without a forest).
 */
export function layOutGrove(
  world: WorldData,
  rng: Rng,
  taken: (p: Point) => boolean = () => false,
): Grove | null {
  const { spawn } = world;
  const chokepoints = rng.shuffle(
    world.chokepoints.filter(
      (c) =>
        c.guards.length > 0 &&
        Math.hypot(c.x - spawn.x, c.z - spawn.z) >= SPAWN_CLEARANCE &&
        // Another curse's thing already stands on it (#5's gate, #12's snowman); a house by its
        // own door is fine.
        world.obstacles.every((o) => Math.hypot(o.x - c.x, o.z - c.z) >= ON_SPOT),
    ),
  );
  for (const c of chokepoints) {
    const barrier = { x: c.x, z: c.z, r: BARRIER_RADIUS[c.kind] };
    const reach = floorReach(world, [...world.obstacles, barrier]);
    const near = world.trees
      .map((t, index) => ({ x: t.x, z: t.z, index }))
      .filter(
        (t) =>
          Math.hypot(t.x - c.x, t.z - c.z) <= NEAR_BARRIER &&
          Math.hypot(t.x - spawn.x, t.z - spawn.z) >= SPAWN_CLEARANCE &&
          !taken(t) &&
          canReach(world.grid, reach, t, TOUCH_REACH - 0.15),
      )
      .sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
    const trees: Grove['trees'] = [];
    for (const t of near) {
      if (trees.length === LIGHTS) break;
      if (trees.every((o) => Math.hypot(o.x - t.x, o.z - t.z) >= SPACING)) trees.push(t);
    }
    if (trees.length === LIGHTS) return { barrier, trees };
  }
  return null;
}

export type Phase = 'idle' | 'show' | 'input' | 'next' | 'wrong' | 'open';

/**
 * The trees' game: show a sequence, take it back touch by touch. Each round right makes the next
 * one a tree longer; a mistake starts over from START_LENGTH with a new sequence.
 */
export class Simon {
  phase: Phase = 'idle';
  sequence: number[] = [];
  /** Right touches so far this round. */
  entered = 0;
  /** Ticks in the current phase. */
  t = 0;
  /** The last touch, for the view's flash. */
  flash: { tree: number; right: boolean; at: number } | null = null;

  constructor(private readonly rng: Rng) {}

  get length(): number {
    return this.sequence.length;
  }

  /** Ticks the show of the current sequence lasts. */
  get showTicks(): number {
    return SHOW_LEAD + this.length * (SHOW_ON + SHOW_GAP);
  }

  /** The tree lit by the show right now, or -1. */
  get lit(): number {
    if (this.phase !== 'show' || this.t < SHOW_LEAD) return -1;
    const k = Math.floor((this.t - SHOW_LEAD) / (SHOW_ON + SHOW_GAP));
    const into = (this.t - SHOW_LEAD) % (SHOW_ON + SHOW_GAP);
    return into < SHOW_ON ? (this.sequence[k] ?? -1) : -1;
  }

  step(near: boolean): void {
    this.t++;
    if (this.phase === 'idle' && near) this.restart();
    else if (this.phase === 'show' && this.t >= this.showTicks) this.enter('input');
    else if (this.phase === 'next' && this.t >= NEXT_PAUSE) this.enter('show');
    else if (this.phase === 'wrong' && this.t >= WRONG_PAUSE) this.restart();
  }

  /** A touch on tree `i`; only call it in the 'input' phase. */
  touch(i: number, tick: number): 'right' | 'wrong' | 'open' {
    const right = this.sequence[this.entered] === i;
    this.flash = { tree: i, right, at: tick };
    if (!right) {
      this.enter('wrong');
      return 'wrong';
    }
    if (++this.entered < this.length) return 'right';
    if (this.length >= GOAL_LENGTH) {
      this.enter('open');
      return 'open';
    }
    this.sequence.push(this.pick());
    this.enter('next');
    return 'right';
  }

  private restart(): void {
    this.sequence = Array.from({ length: START_LENGTH }, () => this.pick());
    this.enter('show');
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
    this.entered = 0;
  }

  private pick(): number {
    return this.rng.int(0, LIGHTS - 1);
  }
}

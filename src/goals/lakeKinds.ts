import { DT } from '../core/loop';
import { blockRunUpFloor, runUpFrom } from '../world/lakes';
import type { LakeSites, Obstacle, Point } from '../world/types';
import type { BreakState, GoalContext, GoalRuntime, LetterState, PatternState } from './types';

/** An ice block breaks when the elf hits it at least this fast: 70 % of his walking speed. */
export const BREAK_SPEED = 2.8;
/** Weak hits a block shows as cracks (it still needs one hard hit). */
const MAX_CRACKS = 2;
/** The elf touches a star point within this distance of its centre. */
const POINT_REACH = 0.6;
/** Drawing order of a five-pointed star, back to the first point to close it. */
export const STAR_ORDER: readonly number[] = [0, 2, 4, 1, 3, 0];
/** The elf catches the letter within this distance. */
export const LETTER_CATCH = 0.6;
/** Seconds between two gusts (after the letter has landed). */
const GUST_EVERY = { min: 4, max: 6 } as const;
/** A gust carries the letter this far (metres) over this many seconds. */
export const GUST_DISTANCE = { min: 3, max: 5 } as const;
const GUST_TIME = 1.4;
/** The letter slips away from an elf closer than this, then not again for FLEE_COOLDOWN s. */
const FLEE_RADIUS = 1.8;
const FLEE_DISTANCE = { min: 1.1, max: 2 } as const;
const FLEE_TIME = 0.7;
const FLEE_COOLDOWN = 2.5;
/** Height the shards fly from: out of the broken block, up from the star, off the letter. */
const BLOCK_Y = 0.8;
const STAR_Y = 2.6;
const LETTER_Y = 1.2;

function lakeSites(ctx: GoalContext): LakeSites {
  if (!ctx.lakes) throw new Error(`Goal ${ctx.def.id} needs the lakes' goal sites`);
  return ctx.lakes;
}

export interface BreakRuntime extends GoalRuntime {
  readonly state: BreakState;
  /** Shake event: the blocks not yet broken slide to other spots in their lakes. */
  slide(pick: (spots: readonly Point[]) => Point, slowsAt: (p: Point) => boolean): void;
}

/**
 * Įšalusios dovanos: three blocks with presents frozen inside. A hit at BREAK_SPEED or faster
 * breaks one; a slower one only cracks it. The last block releases the shard.
 */
export function breakGoal(ctx: GoalContext): BreakRuntime {
  const sites = lakeSites(ctx);
  // The blocks are the world's obstacles themselves: moving one moves its collision too.
  const obstacles: Obstacle[] = sites.blocks;
  const state: BreakState = {
    kind: 'break',
    blocks: sites.blocks.map((b) => ({ x: b.x, z: b.z, color: b.color, cracks: 0, broken: false })),
  };
  const broken = (): number => state.blocks.filter((b) => b.broken).length;
  ctx.events.on('player:bump', (e) => {
    if (!ctx.isActive()) return;
    const k = state.blocks.findIndex((b) => !b.broken && b.x === e.x && b.z === e.z);
    const b = state.blocks[k];
    if (!b) return;
    if (e.speed < BREAK_SPEED) {
      b.cracks = Math.min(MAX_CRACKS, b.cracks + 1);
      ctx.events.emit('block:cracked', { index: k, speed: e.speed });
      return;
    }
    b.broken = true;
    const o = obstacles[k];
    const at = o ? ctx.world.obstacles.indexOf(o) : -1;
    if (at >= 0) ctx.world.obstacles.splice(at, 1);
    const n = broken();
    ctx.events.emit('block:broken', { index: k, color: b.color, n, total: state.blocks.length });
    ctx.cheer(ctx.def.cheer.step);
    ctx.progress(n, state.blocks.length);
    if (n === state.blocks.length) {
      ctx.solve({ x: b.x, z: b.z, fromX: b.x, fromY: BLOCK_Y, fromZ: b.z });
    }
  });
  return {
    state,
    progress: () => ({ n: broken(), total: state.blocks.length }),
    slide: (pick, slowsAt) => {
      state.blocks.forEach((b, k) => {
        const o = sites.blocks[k];
        if (b.broken || !o) return;
        const { grid, obstacles, spawn } = ctx.world;
        const open = blockRunUpFloor(
          grid,
          obstacles.filter((other) => other !== o),
          spawn,
        );
        const clear = (p: Point): boolean => !slowsAt(p);
        const p = ctx.player;
        const free = sites.blockSpots.filter(
          (s) =>
            s.lake === o.lake &&
            Math.hypot(s.x - b.x, s.z - b.z) > 0.8 &&
            Math.hypot(s.x - p.x, s.z - p.z) > o.r + 0.6 &&
            state.blocks.every(
              (q, j) => j === k || q.broken || Math.hypot(s.x - q.x, s.z - q.z) > o.r * 2 + 0.6,
            ) &&
            runUpFrom({ ...s, r: o.r }, open, clear) !== null,
        );
        if (free.length === 0) return;
        const to = pick(free);
        o.x = b.x = to.x;
        o.z = b.z = to.z;
        ctx.events.emit('block:moved', { index: k, x: to.x, z: to.z });
      });
    },
  };
}

export interface PatternRuntime extends GoalRuntime {
  readonly state: PatternState;
  /** Shake event: the last line of the pattern melts away (one point back). */
  melt(): void;
}

/**
 * Čiuožimo raštas: the Guiding Star on the big lake. Only the next point glows; touching it
 * draws a line from the last one. Back on the first point the star closes and gives the shard.
 */
export function patternGoal(ctx: GoalContext): PatternRuntime {
  const { star } = lakeSites(ctx);
  const state: PatternState = {
    kind: 'pattern',
    centre: { x: star.x, z: star.z },
    points: star.points.map((p) => ({ ...p })),
    order: [...STAR_ORDER],
    touched: 0,
  };
  const total = STAR_ORDER.length - 1;
  const lines = (): number => Math.max(0, state.touched - 1);
  /** The elf must step onto the next point, not just stand where it appears. */
  let wasOn = true;
  const onNextPoint = (): boolean => {
    const next = state.points[state.order[state.touched] ?? -1];
    return (
      next !== undefined && Math.hypot(ctx.player.x - next.x, ctx.player.z - next.z) <= POINT_REACH
    );
  };
  return {
    state,
    progress: () => ({ n: lines(), total }),
    update: () => {
      if (state.touched >= state.order.length) return;
      const on = onNextPoint();
      const stepped = on && !wasOn;
      wasOn = on;
      if (!stepped) return;
      state.touched++;
      wasOn = true;
      ctx.events.emit('star:point', { touched: state.touched, lines: lines(), total });
      if (state.touched < 2) return;
      ctx.cheer(ctx.def.cheer.step);
      ctx.progress(lines(), total);
      if (state.touched === state.order.length) {
        ctx.solve({ x: star.x, z: star.z, fromX: star.x, fromY: STAR_Y, fromZ: star.z });
      }
    },
    melt: () => {
      if (state.touched < 2 || state.touched >= state.order.length) return;
      state.touched--;
      wasOn = onNextPoint();
      ctx.events.emit('star:melted', { lines: lines(), total });
      ctx.progress(lines(), total);
    },
  };
}

export interface LetterRuntime extends GoalRuntime {
  readonly state: LetterState;
  /** Shake event: a strong gust blows the letter to the far side of the lake. */
  blowAway(): void;
}

/**
 * Laiškas vėjyje: an old letter on the big lake. Gusts carry it a few metres every few seconds
 * and it slips away when the elf comes close; running into it catches it.
 */
export function letterGoal(ctx: GoalContext): LetterRuntime {
  const sites = lakeSites(ctx);
  const grid = ctx.world.grid;
  const spots = sites.letterTiles.map((i) => {
    const p = grid.pos(i);
    return grid.tileCenter(p.x, p.z);
  });
  const state: LetterState = {
    kind: 'letter',
    x: sites.letter.x,
    z: sites.letter.z,
    flight: null,
    caught: false,
  };
  const rng = ctx.rng;
  let gustIn = rng.range(GUST_EVERY.min, GUST_EVERY.max);
  let fleeIn = 0;
  const fly = (to: Point, time: number): void => {
    state.flight = { fromX: state.x, fromZ: state.z, toX: to.x, toZ: to.z, t: 0, time };
    ctx.events.emit('letter:blown', { x: to.x, z: to.z });
  };
  const away = (from: Point, min: number, max: number): Point | null => {
    const d = (p: Point): number => Math.hypot(p.x - state.x, p.z - state.z);
    const band = spots.filter((p) => d(p) >= min && d(p) <= max);
    if (band.length === 0) return null;
    // Of the spots in the band, the one furthest from `from`; ties by list order.
    let best = band[0] as Point;
    let bestD = -1;
    for (const p of band) {
      const dd = Math.hypot(p.x - from.x, p.z - from.z);
      if (dd > bestD + 1e-9) {
        best = p;
        bestD = dd;
      }
    }
    return best;
  };
  return {
    state,
    progress: () => ({ n: state.caught ? 1 : 0, total: 1 }),
    update: () => {
      if (state.caught) return;
      const p = ctx.player;
      if (Math.hypot(p.x - state.x, p.z - state.z) <= LETTER_CATCH) {
        state.caught = true;
        state.flight = null;
        ctx.events.emit('letter:caught', { x: state.x, z: state.z });
        ctx.progress(1, 1);
        ctx.solve({ x: state.x, z: state.z, fromX: state.x, fromY: LETTER_Y, fromZ: state.z });
        return;
      }
      fleeIn = Math.max(0, fleeIn - DT);
      const f = state.flight;
      if (f) {
        f.t = Math.min(f.time, f.t + DT);
        const k = f.t / f.time;
        // Eases out: blown fast at first, then it skids to a stop.
        const e = 1 - (1 - k) * (1 - k);
        state.x = f.fromX + (f.toX - f.fromX) * e;
        state.z = f.fromZ + (f.toZ - f.fromZ) * e;
        if (f.t >= f.time) state.flight = null;
        return;
      }
      if (fleeIn <= 0 && Math.hypot(p.x - state.x, p.z - state.z) < FLEE_RADIUS) {
        const to = away(p, FLEE_DISTANCE.min, FLEE_DISTANCE.max);
        fleeIn = FLEE_COOLDOWN;
        if (to) {
          fly(to, FLEE_TIME);
          return;
        }
      }
      gustIn -= DT;
      if (gustIn > 0) return;
      gustIn = rng.range(GUST_EVERY.min, GUST_EVERY.max);
      const d = (q: Point): number => Math.hypot(q.x - state.x, q.z - state.z);
      let band = spots.filter((q) => d(q) >= GUST_DISTANCE.min && d(q) <= GUST_DISTANCE.max);
      // In the middle of a small lake nothing is 3 m away on the ice: a shorter gust then.
      if (band.length === 0) band = spots.filter((q) => d(q) >= 1.5 && d(q) <= GUST_DISTANCE.max);
      const to = band.length > 0 ? rng.pick(band) : null;
      if (to) fly(to, GUST_TIME);
    },
    blowAway: () => {
      if (state.caught) return;
      const to = away(ctx.player, GUST_DISTANCE.min, Infinity) ?? away(ctx.player, 1.5, Infinity);
      if (to) fly(to, GUST_TIME * 1.2);
      gustIn = rng.range(GUST_EVERY.min, GUST_EVERY.max) + GUST_TIME;
    },
  };
}

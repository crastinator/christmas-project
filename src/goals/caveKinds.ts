import type { Rng } from '../core/rng';
import { TileFlag } from '../world/grid';
import { heightAt } from '../world/height';
import type { CaveSites, Point } from '../world/types';
import { REACH } from './kinds';
import type {
  CarryState,
  EmberState,
  GoalContext,
  GoalRuntime,
  KuciosItem,
  KuciosState,
  OrnamentsState,
} from './types';

/** The Kūčių items in the order they lie on the terraces (foot, first ring, second ring). */
export const KUCIOS_ITEMS: readonly KuciosItem[] = ['bowl', 'candle', 'hay'];
/** How high above the lantern's foot the first shard leaves its flame. */
const LANTERN_TOP = 1.9;
/** Height of the table top and the spruce's star, for the shards' flight. */
const TABLE_TOP = 0.75;
const SPRUCE_TOP = 1.5;
/** The carried ember lights a torch this close (m): from anywhere across the ledge. */
export const TORCH_REACH = 2.3;
/** ...and only this close to the torch's height: one ramp's rise, never the turn above or below. */
export const TORCH_HEIGHT_REACH = 1.2;

function caveSites(ctx: GoalContext): CaveSites {
  if (!ctx.cave) throw new Error(`Goal ${ctx.def.id} needs the cave's goal sites`);
  return ctx.cave;
}

export interface EmberRuntime extends GoalRuntime {
  readonly state: EmberState;
  carried(): number | null;
  /** Where a new ember glows now: the highest lit torch, or the old campfire. */
  source(): Point;
  /** Shake event: the carried ember goes out, a new one glows at the last torch or the fire. */
  douse(): void;
}

/**
 * Grinčo žiburys (the tutorial): an ember still glows in the old campfire at the foot of the
 * mountain. Carried up the ledge to the big lantern at the cave mouth, it lights it: the icicle
 * curtain melts and the cave opens. On the way it lights the torches on the cliff. Into the abyss
 * with it, or a shake, and it is out: a new one glows at the highest lit torch (or the campfire).
 */
export function emberGoal(ctx: GoalContext): EmberRuntime {
  const s = caveSites(ctx);
  const { grid } = ctx.world;
  const state: EmberState = { kind: 'ember', ember: 'fire', torches: s.torches.map(() => false) };
  const source = (): Point => {
    const k = state.torches.lastIndexOf(true);
    return k >= 0 ? (s.torches[k] ?? s.fire) : s.fire;
  };
  const back = (reason: 'fell' | 'shake' | 'faint'): void => {
    if (state.ember !== 'carried') return;
    state.ember = 'fire';
    ctx.events.emit('ember:lost', { reason });
  };
  ctx.interact({
    id: 'ember',
    get x() {
      return source().x;
    },
    get z() {
      return source().z;
    },
    radius: REACH,
    verb: 'act.takeEmber',
    needsHands: true,
    enabled: () => state.ember === 'fire',
    act: () => {
      state.ember = 'carried';
      ctx.events.emit('ember:taken', {});
    },
  });
  ctx.interact({
    id: 'lantern',
    x: s.lantern.x,
    z: s.lantern.z,
    radius: REACH,
    verb: 'act.light',
    enabled: () => state.ember === 'carried',
    act: () => {
      state.ember = 'lit';
      // The lantern's light melts the icicle curtain: the cave is open from now on.
      for (const i of s.curtain) grid.setFlag(i, TileFlag.Walkable, true);
      ctx.events.emit('lantern:lit', { x: s.lantern.x, z: s.lantern.z });
      ctx.cheer(ctx.def.cheer.step);
      ctx.progress(1, 1);
      const y = heightAt(ctx.world, s.lantern.x, s.lantern.z) + LANTERN_TOP;
      ctx.solve({ ...s.shards.lantern, fromX: s.lantern.x, fromY: y, fromZ: s.lantern.z });
    },
  });
  ctx.events.on('player:fall', () => {
    back('fell');
  });
  ctx.events.on('player:faint', () => {
    back('faint');
  });
  return {
    state,
    progress: () => ({ n: state.ember === 'lit' ? 1 : 0, total: 1 }),
    carried: () => (state.ember === 'carried' ? 0 : null),
    source,
    douse: () => {
      back('shake');
    },
    update: () => {
      if (state.ember !== 'carried') return;
      const p = ctx.player;
      s.torches.forEach((t, k) => {
        if (state.torches[k] || Math.hypot(p.x - t.x, p.z - t.z) > TORCH_REACH) return;
        if (Math.abs(p.y - heightAt(ctx.world, t.x, t.z)) > TORCH_HEIGHT_REACH) return;
        state.torches[k] = true;
        ctx.events.emit('torch:lit', { index: k, x: t.x, z: t.z });
      });
    },
  };
}

/** Shared by the two carrying goals of the cave: pick up one at a time, put it in one place. */
function carryGoal(
  ctx: GoalContext,
  things: CarryState[],
  name: 'item' | 'straw',
  target: Point,
  verb: 'act.set' | 'act.hang',
  shard: { at: Point; fromY: number },
  setPlaced: (n: number) => void,
): { carried: () => number | null; drop: (k: number, at: Point) => void } {
  let carried: number | null = null;
  const total = things.length;
  const placed = (): number => things.filter((t) => t.state === 'placed').length;
  const home = (k: number): void => {
    const t = things[k];
    if (!t) return;
    t.state = 'ground';
    t.x = t.home.x;
    t.z = t.home.z;
  };
  things.forEach((t, k) => {
    ctx.interact({
      id: `${name}:${k}`,
      get x() {
        return t.x;
      },
      get z() {
        return t.z;
      },
      radius: REACH,
      verb: 'act.pickup',
      needsHands: true,
      enabled: () => t.state === 'ground' && carried === null,
      act: () => {
        t.state = 'carried';
        carried = k;
        ctx.events.emit(`${name}:pickup`, { index: k });
      },
    });
  });
  ctx.interact({
    id: name === 'item' ? 'table' : 'spruce',
    x: target.x,
    z: target.z,
    radius: REACH,
    verb,
    enabled: () => carried !== null,
    act: () => {
      const k = carried;
      const t = k === null ? undefined : things[k];
      if (k === null || !t) return;
      carried = null;
      t.state = 'placed';
      t.x = target.x;
      t.z = target.z;
      const n = placed();
      setPlaced(n);
      ctx.events.emit(`${name}:placed`, { index: k, n, total });
      ctx.cheer(ctx.def.cheer.step);
      ctx.progress(n, total);
      if (n === total) {
        const y = heightAt(ctx.world, target.x, target.z) + shard.fromY;
        ctx.solve({ ...shard.at, fromX: target.x, fromY: y, fromZ: target.z });
      }
    },
  });
  // Into the abyss with it, or out of hearts: it is back where it lay.
  const lose = () => {
    if (carried === null) return;
    const k = carried;
    carried = null;
    home(k);
    ctx.events.emit(`${name}:lost`, { index: k });
  };
  ctx.events.on('player:fall', lose);
  ctx.events.on('player:faint', lose);
  return {
    carried: () => carried,
    drop: (k, at) => {
      const t = things[k];
      if (!t || t.state !== 'placed') return;
      t.state = 'ground';
      t.x = at.x;
      t.z = at.z;
      setPlaced(placed());
      ctx.progress(placed(), total);
    },
  };
}

export interface KuciosRuntime extends GoalRuntime {
  readonly state: KuciosState;
  carried(): number | null;
  /** Whether a shake can slide an item off the table (some are on it, not all yet). */
  canSlide(): boolean;
  /** Shake event: an item slides off the table and lands on a lower terrace. */
  slideOff(rng: Rng): void;
}

/**
 * Kūčių stalas: a bowl of kūčiukai, a candle and hay for under the cloth lie on the terraces.
 * Carried one at a time to the empty table in the cave; the third brings the shard.
 */
export function kuciosGoal(ctx: GoalContext): KuciosRuntime {
  const s = caveSites(ctx);
  const state: KuciosState = {
    kind: 'kucios',
    items: s.items.map((p, k) => ({
      item: KUCIOS_ITEMS[k] ?? 'bowl',
      x: p.x,
      z: p.z,
      home: { ...p },
      state: 'ground',
    })),
    placed: 0,
  };
  const carry = carryGoal(
    ctx,
    state.items,
    'item',
    s.table,
    'act.set',
    { at: s.shards.table, fromY: TABLE_TOP + 0.4 },
    (n) => {
      state.placed = n;
    },
  );
  const total = state.items.length;
  const canSlide = (): boolean => state.placed > 0 && state.placed < total;
  return {
    state,
    progress: () => ({ n: state.placed, total }),
    carried: carry.carried,
    canSlide,
    slideOff: (rng) => {
      if (!canSlide()) return;
      const on = state.items.map((t, k) => ({ t, k })).filter(({ t }) => t.state === 'placed');
      const { k } = rng.pick(on);
      // Somewhere off the elf's feet on a lower terrace.
      const p = ctx.player;
      const spots = s.itemSpots.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) > 1.5);
      const to = rng.pick(spots.length > 0 ? spots : s.itemSpots);
      carry.drop(k, to);
      ctx.events.emit('item:slid', { index: k, x: to.x, z: to.z });
    },
  };
}

export interface OrnamentsRuntime extends GoalRuntime {
  readonly state: OrnamentsState;
  carried(): number | null;
  /** Whether a shake can knock an ornament off the spruce (some hang, not all yet). */
  canFall(): boolean;
  /** Shake event: an ornament falls off the spruce onto the cave floor. */
  knockOff(rng: Rng): void;
}

/**
 * Kreiva eglutė: three straw ornaments (šiaudinukai) lie on the ledges farthest from the path.
 * Carried one at a time and hung on the crooked spruce in the cave; the third brings the shard.
 */
export function ornamentsGoal(ctx: GoalContext): OrnamentsRuntime {
  const s = caveSites(ctx);
  const state: OrnamentsState = {
    kind: 'ornaments',
    straws: s.straws.map((p) => ({ x: p.x, z: p.z, home: { ...p }, state: 'ground' })),
    placed: 0,
  };
  const carry = carryGoal(
    ctx,
    state.straws,
    'straw',
    s.spruce,
    'act.hang',
    { at: s.shards.spruce, fromY: SPRUCE_TOP },
    (n) => {
      state.placed = n;
    },
  );
  const total = state.straws.length;
  const canFall = (): boolean => state.placed > 0 && state.placed < total;
  return {
    state,
    progress: () => ({ n: state.placed, total }),
    carried: carry.carried,
    canFall,
    knockOff: (rng) => {
      if (!canFall()) return;
      const on = state.straws.map((t, k) => ({ t, k })).filter(({ t }) => t.state === 'placed');
      const { k } = rng.pick(on);
      const to = rng.pick(s.strawFloor);
      carry.drop(k, to);
      ctx.events.emit('straw:fell', { index: k, x: to.x, z: to.z });
    },
  };
}

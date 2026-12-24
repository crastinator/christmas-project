import type { PresentColor } from '../events/bus';

/** Roof colour of each house model (art/blender/kit.py: House_A berry, B blue, C green). */
export const HOUSE_COLOR: readonly PresentColor[] = ['red', 'blue', 'green'];
import { BELL_GROVE, place } from '../world/templates';
import type { GoalSites } from '../world/types';
import type {
  DeliverGoalDef,
  DeliverState,
  GoalContext,
  GoalRuntime,
  LightState,
  SequenceState,
} from './types';

/** Reach for anything the elf uses (lamps, presents, bells, planks, beacons), metres from his centre. */
export const REACH = 1.35;
/** Height of the tree star, for the shard's flight (Tree_Big × 0.9). */
const STAR_Y = 3.9;
const CHIMNEY_Y = 2.6;

/** The forest's goal sites; a forest goal in a world without them is a programming error. */
function forestSites(ctx: GoalContext): GoalSites {
  if (!ctx.sites) throw new Error(`Goal ${ctx.def.id} needs the forest's goal sites`);
  return ctx.sites;
}

export function lightGoal(ctx: GoalContext): GoalRuntime {
  const lamps = forestSites(ctx).lamps;
  const state: LightState = { kind: 'light', lit: lamps.map(() => false) };
  const count = (): number => state.lit.filter(Boolean).length;
  lamps.forEach((l, i) => {
    ctx.interact({
      id: `lamp:${i}`,
      x: l.x,
      z: l.z,
      radius: REACH,
      verb: 'act.light',
      enabled: () => !state.lit[i],
      act: () => {
        state.lit[i] = true;
        const n = count();
        ctx.events.emit('lamp:lit', { index: i, lit: n, total: lamps.length });
        ctx.cheer(ctx.def.cheer.step);
        ctx.progress(n, lamps.length);
        if (n === lamps.length) {
          // The star lights up and the shard drops to the foot of the tree, where the elf began.
          const s = ctx.world.spawn;
          ctx.solve({ x: s.x, z: s.z, fromX: 0, fromY: STAR_Y, fromZ: 0 });
        }
      },
    });
  });
  return { state, progress: () => ({ n: count(), total: lamps.length }) };
}

export interface DeliverRuntime extends GoalRuntime {
  readonly state: DeliverState;
  carried(): number | null;
  /** Shake events: put a present elsewhere (ground only) or drop the carried one here. */
  movePresent(index: number, x: number, z: number): void;
  dropCarried(x: number, z: number): void;
}

export function deliverGoal(ctx: GoalContext, def: DeliverGoalDef): DeliverRuntime {
  const sites = forestSites(ctx);
  const houses = ctx.world.houses;
  const colors = [...def.colors];
  // A house wants the present of its roof's colour; its bow wears the same colour.
  const houseColors = houses.map((h): PresentColor => HOUSE_COLOR[h.variant] ?? 'red');
  const state: DeliverState = {
    kind: 'deliver',
    presents: colors.map((color, i) => {
      const p = sites.presents[i] ?? sites.presentSpots[i] ?? ctx.world.spawn;
      return { color, x: p.x, z: p.z, state: 'ground', house: null };
    }),
    houseColors,
  };
  let carried: number | null = null;
  const delivered = (): number => state.presents.filter((p) => p.state === 'delivered').length;

  state.presents.forEach((p, i) => {
    ctx.interact({
      id: `present:${i}`,
      get x() {
        return p.x;
      },
      get z() {
        return p.z;
      },
      radius: REACH,
      verb: 'act.pickup',
      needsHands: true,
      enabled: () => p.state === 'ground',
      act: () => {
        p.state = 'carried';
        carried = i;
        ctx.events.emit('present:pickup', { index: i, color: p.color });
      },
    });
  });
  houses.forEach((h, k) => {
    ctx.interact({
      id: `house:${k}`,
      x: h.door.x,
      z: h.door.z,
      radius: REACH,
      verb: 'act.deliver',
      enabled: () => carried !== null && !state.presents.some((p) => p.house === k),
      act: () => {
        if (carried === null) return;
        const p = state.presents[carried];
        if (!p) return;
        if (houseColors[k] !== p.color) {
          ctx.events.emit('present:rejected', { index: carried, house: k, color: p.color });
          return;
        }
        p.state = 'delivered';
        p.house = k;
        p.x = h.door.x;
        p.z = h.door.z;
        ctx.events.emit('present:delivered', { index: carried, house: k });
        carried = null;
        const n = delivered();
        ctx.cheer(ctx.def.cheer.step);
        ctx.progress(n, colors.length);
        if (n === colors.length) {
          // The last house thanks the elf: a shard pops out of its chimney and lands at the door.
          ctx.solve({ x: h.door.x, z: h.door.z, fromX: h.x, fromY: CHIMNEY_Y, fromZ: h.z });
        }
      },
    });
  });

  const dropCarried = (x: number, z: number): void => {
    if (carried === null) return;
    const p = state.presents[carried];
    if (p) {
      p.state = 'ground';
      p.x = x;
      p.z = z;
      ctx.events.emit('present:dropped', { index: carried, x, z });
    }
    carried = null;
  };
  // Out of hearts: the present lies where he fell over.
  ctx.events.on('player:faint', (e) => {
    dropCarried(e.x, e.z);
  });
  return {
    state,
    progress: () => ({ n: delivered(), total: colors.length }),
    carried: () => carried,
    movePresent: (i, x, z) => {
      const p = state.presents[i];
      if (!p || p.state !== 'ground') return;
      p.x = x;
      p.z = z;
      ctx.events.emit('present:moved', { index: i, x, z });
    },
    dropCarried,
  };
}

export interface SequenceRuntime extends GoalRuntime {
  readonly state: SequenceState;
  /** Shake event: two bells trade posts and the count starts over (the stone still holds). */
  swap(a: number, b: number): void;
}

export function sequenceGoal(ctx: GoalContext): SequenceRuntime {
  const sites = forestSites(ctx);
  const posts = sites.bells;
  const sizes = posts.map((_, i) => i);
  // A carved order that is never simply small → large, and bells hung in yet another order.
  let order = ctx.rng.shuffle([...sizes]);
  if (order.every((s, i) => s === i)) order = [...order.slice(1), ...order.slice(0, 1)];
  const sizeAtPost = ctx.rng.shuffle([...sizes]);
  const state: SequenceState = { kind: 'sequence', order, sizeAtPost, step: 0, awake: false };

  posts.forEach((post, k) => {
    const spot = place(post, { x: 0, z: BELL_GROVE.ringDistance });
    ctx.interact({
      id: `bell:${k}`,
      x: spot.x,
      z: spot.z,
      radius: REACH,
      verb: 'act.ring',
      enabled: () => !state.awake,
      act: () => {
        const size = state.sizeAtPost[k] ?? 0;
        const correct = state.order[state.step] === size;
        state.step = correct ? state.step + 1 : 0;
        ctx.events.emit('bell:rung', { post: k, size, correct, step: state.step });
        if (!correct) return;
        ctx.cheer(ctx.def.cheer.step);
        ctx.progress(state.step, state.order.length);
        if (state.step === state.order.length) {
          state.awake = true;
          const pen = sites.pen;
          const gate = place(pen, { x: 0, z: pen.radius + 1.1 });
          ctx.solve({ x: gate.x, z: gate.z, fromX: pen.x, fromY: 1.6, fromZ: pen.z });
        }
      },
    });
  });
  const stone = place(sites.bellStone, { x: 0, z: 1.1 });
  ctx.interact({
    id: 'stone',
    x: stone.x,
    z: stone.z,
    radius: REACH,
    verb: 'act.read',
    enabled: () => !state.awake,
    act: () => {
      ctx.events.emit('stone:read', { order: [...state.order] });
    },
  });

  return {
    state,
    progress: () => ({ n: state.step, total: state.order.length }),
    swap: (a, b) => {
      if (state.awake) return;
      const sa = state.sizeAtPost[a];
      const sb = state.sizeAtPost[b];
      if (sa === undefined || sb === undefined) return;
      state.sizeAtPost[a] = sb;
      state.sizeAtPost[b] = sa;
      state.step = 0;
      ctx.events.emit('bells:swapped', { a, b });
    },
  };
}

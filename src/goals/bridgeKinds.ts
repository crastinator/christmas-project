import type { Rng } from '../core/rng';
import { TileFlag } from '../world/grid';
import { heightAt } from '../world/height';
import type { BridgeSites, Point } from '../world/types';
import type { BeaconsState, FarLetterState, GoalContext, GoalRuntime, RepairState } from './types';

/** Reach for planks, the bridge's end and the beacons, metres from the elf's centre. */
export const REACH = 1.35;
/** The elf takes the letter within this distance. */
export const TAKE_LETTER = 0.6;
/** Seconds a shake's gust carries the letter to another pillar. */
const LETTER_FLIGHT = 1.6;
const TICK = 1 / 60;

function bridgeSites(ctx: GoalContext): BridgeSites {
  if (!ctx.bridges) throw new Error(`Goal ${ctx.def.id} needs the bridges' goal sites`);
  return ctx.bridges;
}

export interface RepairRuntime extends GoalRuntime {
  readonly state: RepairState;
  carried(): number | null;
  /** Where the elf stands to lay the next plank: the end of the bridge so far. */
  laySpot(): Point;
  /** Shake event: the last plank laid slides off into the abyss and is back on the camp. */
  slideOff(): void;
}

/**
 * Pataisyk tiltą (the tutorial): three wooden planks lie on the camp; carried one at a time to the
 * broken bridge's end, each fills the next gap. The mended bridge leads to the shard. A plank
 * dropped into the abyss (the elf fell) is back where it lay.
 */
export function repairGoal(ctx: GoalContext): RepairRuntime {
  const s = bridgeSites(ctx);
  const { grid } = ctx.world;
  const bridge = s.bridges[0];
  if (!bridge) throw new Error('no broken bridge');
  const state: RepairState = {
    kind: 'repair',
    planks: s.planks.map((p) => ({ x: p.x, z: p.z, home: { ...p }, state: 'ground', gap: -1 })),
    laid: 0,
  };
  let carried: number | null = null;
  const total = s.gaps.length;
  const tileCentre = (i: number): Point => {
    const p = grid.pos(i);
    return grid.tileCenter(p.x, p.z);
  };
  const laySpot = (): Point => {
    const k = bridge.tiles.length - total + state.laid - 1;
    return tileCentre(bridge.tiles[k] ?? bridge.tiles[0] ?? 0);
  };
  const setGap = (i: number, floor: boolean): void => {
    grid.setFlag(i, TileFlag.Chasm, !floor);
    grid.setFlag(i, TileFlag.Walkable, floor);
  };
  const backHome = (k: number): void => {
    const p = state.planks[k];
    if (!p) return;
    p.state = 'ground';
    p.gap = -1;
    p.x = p.home.x;
    p.z = p.home.z;
  };

  state.planks.forEach((p, k) => {
    ctx.interact({
      id: `plank:${k}`,
      get x() {
        return p.x;
      },
      get z() {
        return p.z;
      },
      radius: REACH,
      verb: 'act.pickup',
      enabled: () => carried === null && p.state === 'ground' && state.laid < total,
      act: () => {
        p.state = 'carried';
        carried = k;
        ctx.events.emit('plank:pickup', { index: k });
      },
    });
  });
  ctx.interact({
    id: 'gap',
    get x() {
      return laySpot().x;
    },
    get z() {
      return laySpot().z;
    },
    radius: REACH,
    verb: 'act.lay',
    enabled: () => carried !== null && state.laid < total,
    act: () => {
      const k = carried;
      const p = k === null ? undefined : state.planks[k];
      const gap = s.gaps[state.laid];
      if (k === null || !p || gap === undefined) return;
      setGap(gap, true);
      const c = tileCentre(gap);
      p.state = 'laid';
      p.gap = state.laid;
      p.x = c.x;
      p.z = c.z;
      carried = null;
      state.laid++;
      ctx.events.emit('plank:laid', { index: k, gap, n: state.laid, total });
      ctx.cheer(ctx.def.cheer.step);
      ctx.progress(state.laid, total);
      if (state.laid === total) {
        const mid = tileCentre(s.gaps[1] ?? gap);
        const y = bridge.level + 0.6;
        ctx.solve({ ...s.bridgeShard, fromX: mid.x, fromY: y, fromZ: mid.z });
      }
    },
  });
  // Into the abyss with a plank: it is back on the camp, the elf on solid ground.
  ctx.events.on('player:fall', () => {
    if (carried === null) return;
    const k = carried;
    carried = null;
    backHome(k);
    ctx.events.emit('plank:lost', { index: k });
  });

  return {
    state,
    progress: () => ({ n: state.laid, total }),
    carried: () => carried,
    laySpot,
    slideOff: () => {
      if (state.laid === 0 || state.laid >= total) return;
      const n = state.laid - 1;
      const gap = s.gaps[n];
      const k = state.planks.findIndex((p) => p.state === 'laid' && p.gap === n);
      if (gap === undefined || k < 0) return;
      setGap(gap, false);
      state.laid = n;
      backHome(k);
      ctx.events.emit('plank:slid', { index: k, gap });
      ctx.progress(state.laid, total);
    },
  };
}

export interface BeaconsRuntime extends GoalRuntime {
  readonly state: BeaconsState;
}

/**
 * Signaliniai žiburiai: a cold beacon on each of the three summits. Lit with the elf's lantern;
 * when all three burn their beams meet over one pillar and the shard comes down there.
 */
export function beaconsGoal(ctx: GoalContext): BeaconsRuntime {
  const s = bridgeSites(ctx);
  const state: BeaconsState = {
    kind: 'beacons',
    beacons: s.beacons.map((b) => ({ x: b.x, z: b.z, lit: false })),
    meet: { ...s.beamShard },
  };
  const lit = (): number => state.beacons.filter((b) => b.lit).length;
  const total = state.beacons.length;
  state.beacons.forEach((b, k) => {
    ctx.interact({
      id: `beacon:${k}`,
      x: b.x,
      z: b.z,
      radius: REACH,
      verb: 'act.light',
      enabled: () => !b.lit,
      act: () => {
        b.lit = true;
        const n = lit();
        ctx.events.emit('beacon:lit', { index: k, lit: n, total });
        ctx.cheer(ctx.def.cheer.step);
        ctx.progress(n, total);
        if (n < total) return;
        // The shard drops out of the point where the three beams cross, high over the pillars.
        const top = Math.max(...state.beacons.map((q) => heightAt(ctx.world, q.x, q.z)));
        ctx.solve({ ...state.meet, fromX: state.meet.x, fromY: top + 3.5, fromZ: state.meet.z });
      },
    });
  });
  return { state, progress: () => ({ n: lit(), total }) };
}

export interface FarLetterRuntime extends GoalRuntime {
  readonly state: FarLetterState;
  /** Shake event: a gust carries the letter to another far pillar. */
  canBlowAway(): boolean;
  blowAway(rng: Rng): void;
}

/**
 * Laiškas ant tolimos uolos: the same letter the wind carried over the lakes is caught on the
 * farthest pillar. Walking onto it takes it: the next lines of the letter and the last shard.
 */
export function farLetterGoal(ctx: GoalContext): FarLetterRuntime {
  const s = bridgeSites(ctx);
  const state: FarLetterState = {
    kind: 'farLetter',
    x: s.letter.x,
    z: s.letter.z,
    flight: null,
    taken: false,
  };
  const destinations = (): Point[] => {
    if (state.taken || state.flight) return [];
    const p = ctx.player;
    return s.letterSpots.filter(
      (q) => Math.hypot(q.x - state.x, q.z - state.z) > 1 && Math.hypot(q.x - p.x, q.z - p.z) > 2,
    );
  };
  return {
    state,
    canBlowAway: () => destinations().length > 0,
    progress: () => ({ n: state.taken ? 1 : 0, total: 1 }),
    update: () => {
      if (state.taken) return;
      const f = state.flight;
      if (f) {
        f.t = Math.min(f.time, f.t + TICK);
        const k = f.t / f.time;
        const e = k * k * (3 - 2 * k);
        state.x = f.fromX + (f.toX - f.fromX) * e;
        state.z = f.fromZ + (f.toZ - f.fromZ) * e;
        if (f.t >= f.time) state.flight = null;
        return;
      }
      const p = ctx.player;
      if (Math.hypot(p.x - state.x, p.z - state.z) > TAKE_LETTER) return;
      state.taken = true;
      ctx.events.emit('letter:taken', { x: state.x, z: state.z });
      ctx.progress(1, 1);
      const y = heightAt(ctx.world, state.x, state.z) + 1.2;
      ctx.solve({ x: state.x, z: state.z, fromX: state.x, fromY: y, fromZ: state.z });
    },
    blowAway: (rng) => {
      const far = destinations();
      if (far.length === 0) return;
      const to = rng.pick(far);
      state.flight = {
        fromX: state.x,
        fromZ: state.z,
        toX: to.x,
        toZ: to.z,
        t: 0,
        time: LETTER_FLIGHT,
      };
      ctx.events.emit('letter:blown', { x: to.x, z: to.z });
    },
  };
}

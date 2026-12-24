import { DT } from '../../core/loop';
import type { Rng } from '../../core/rng';
import { PLAYER_RADIUS } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import type { Obstacle, Point, WorldData } from '../../world/types';
import type { Target } from '../target';

/** How many trees by the paths the Grinch enchants. */
export const ENCHANTED = 6;
export const SPELL_TAG = 'ice-spell';
/** The elf passing this close wakes a tree. */
export const TRIGGER = 2.2;
/** A tree only counts as "by the path" if walkable ground is this close. */
const BY_PATH = 1.3;
/** Enchanted trees keep this far apart, so one passer-by wakes one tree. */
const SPACING = 3.5;
/** Ticks the tree takes to freeze before it fires: the elf's warning. */
export const FREEZE_TICKS = 36;
/** A frozen tree rests this long before it can wake again. */
export const REST_TICKS = 8 * 60;
export const NEEDLES = 8;
/** Metres per second; a needle flies this far, then melts. */
export const NEEDLE_SPEED = 7;
export const NEEDLE_RANGE = 4.5;
/** A needle hits the elf when its tip comes this close to his middle. */
export const HIT_RADIUS = PLAYER_RADIUS + 0.08;
/** A hit freezes the elf to the spot this long and pushes him along the needle's way. */
export const STUN_TICKS = 60;
export const KNOCKBACK = 4;

/** 'calm': the globe is done, the spell is off this tree. */
export type TreeState = 'idle' | 'freezing' | 'frozen' | 'calm';

export interface SpellTree extends Point {
  /** Index into world.trees, for the view. */
  index: number;
  state: TreeState;
  /** Ticks left in the current state ('freezing' or 'frozen'). */
  left: number;
  /** Times it has fired, for the view's burst. */
  volleys: number;
  /** Times its ice came off, for the view's burst (it may freeze again within one frame). */
  thaws: number;
}

export interface Needle extends Point {
  /** The tree it flew from: an obstacle around that spot (the trunk, a rock) never stops it. */
  fromX: number;
  fromZ: number;
  dx: number;
  dz: number;
  flown: number;
  id: number;
  /** It has come out over walkable ground: rock and houses stop it from now on. */
  out: boolean;
  /** Another needle of its volley hit: one passer-by is hit once. */
  spent: boolean;
}

/** Trees by the paths, spread out; never one whose trigger circle reaches the start. */
export function pickTrees(world: WorldData, rng: Rng, count = ENCHANTED): SpellTree[] {
  const { grid, spawn } = world;
  const ground = grid
    .indices((i) => grid.has(i, TileFlag.Walkable))
    .map((i) => {
      const p = grid.pos(i);
      return grid.tileCenter(p.x, p.z);
    });
  const candidates = rng.shuffle(
    world.trees
      .map((t, index) => ({ t, index }))
      .filter(
        ({ t }) =>
          Math.hypot(t.x - spawn.x, t.z - spawn.z) > TRIGGER + 1.5 &&
          ground.some((g) => Math.hypot(g.x - t.x, g.z - t.z) < BY_PATH),
      ),
  );
  const out: SpellTree[] = [];
  for (const { t, index } of candidates) {
    if (out.length >= count) break;
    if (out.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < SPACING)) continue;
    out.push({ x: t.x, z: t.z, index, state: 'idle', left: 0, volleys: 0, thaws: 0 });
  }
  return out;
}

/** The spell: trees freeze when the elf passes and shoot a ring of needles, one aimed at him. */
export class IceSpell {
  readonly needles: Needle[] = [];
  private nextId = 1;

  /**
   * `rim`: needles melt on reaching it, so none flies out through the glass. `floor`: whether a
   * point is over walkable ground; past it they melt.
   */
  constructor(
    readonly trees: readonly SpellTree[],
    private readonly rim = Infinity,
    private readonly floor: (x: number, z: number) => boolean = () => true,
  ) {}

  /**
   * One tick; `near` holds the trees the elf is within TRIGGER of. Returns the push of a needle
   * that hit him (m/s), or null. A needle melts on hitting him or an obstacle, where the walkable
   * ground ends, at the rim, or after NEEDLE_RANGE.
   */
  step(
    elf: Target,
    obstacles: readonly Obstacle[],
    near: ReadonlySet<SpellTree> = this.within(elf),
  ): { vx: number; vz: number } | null {
    for (const t of this.trees) {
      if (t.state === 'calm') continue;
      if (t.state === 'idle') {
        if (near.has(t)) {
          t.state = 'freezing';
          t.left = FREEZE_TICKS;
        }
        continue;
      }
      if (--t.left > 0) continue;
      if (t.state === 'freezing') {
        this.fire(t, elf);
        t.state = 'frozen';
        t.left = REST_TICKS;
      } else {
        t.state = 'idle';
        t.thaws++;
      }
    }
    let struck: Needle | null = null;
    let nearest = HIT_RADIUS;
    const step = NEEDLE_SPEED * DT;
    for (let i = this.needles.length - 1; i >= 0; i--) {
      const n = this.needles[i];
      if (!n) continue;
      n.x += n.dx * step;
      n.z += n.dz * step;
      n.flown += step;
      const d = Math.hypot(elf.x - n.x, elf.z - n.z);
      if (!n.spent && !elf.airborne && d < nearest) {
        struck = n;
        nearest = d;
      }
      const onFloor = this.floor(n.x, n.z);
      const walled = n.out && !onFloor;
      n.out ||= onFloor;
      const blocked = obstacles.some(
        (o) =>
          Math.hypot(o.x - n.x, o.z - n.z) < o.r && Math.hypot(o.x - n.fromX, o.z - n.fromZ) >= o.r,
      );
      const over = n.flown >= NEEDLE_RANGE || Math.hypot(n.x, n.z) >= this.rim;
      if (blocked || walled || over) this.needles.splice(i, 1);
    }
    if (!struck) return null;
    const { dx, dz, fromX, fromZ } = struck;
    const at = this.needles.indexOf(struck);
    if (at >= 0) this.needles.splice(at, 1);
    for (const n of this.needles) if (n.fromX === fromX && n.fromZ === fromZ) n.spent = true;
    return { vx: dx * KNOCKBACK, vz: dz * KNOCKBACK };
  }

  /** The elf is gone back to the start: needles melt, a tree still freezing lets go of him. */
  forget(): void {
    this.needles.length = 0;
    for (const t of this.trees) if (t.state === 'freezing') this.thaw(t, 'idle');
  }

  private thaw(t: SpellTree, state: 'idle' | 'calm'): void {
    if (t.state === 'freezing' || t.state === 'frozen') t.thaws++;
    t.state = state;
    t.left = 0;
  }

  private within(elf: Point): Set<SpellTree> {
    return new Set(this.trees.filter((t) => Math.hypot(elf.x - t.x, elf.z - t.z) < TRIGGER));
  }

  /** A ring of NEEDLES, turned so that one flies straight at where the elf stands now. */
  private fire(t: SpellTree, elf: Point): void {
    t.volleys++;
    const aim = Math.atan2(elf.z - t.z, elf.x - t.x);
    for (let k = 0; k < NEEDLES; k++) {
      const a = aim + (k * 2 * Math.PI) / NEEDLES;
      this.needles.push({
        x: t.x,
        z: t.z,
        fromX: t.x,
        fromZ: t.z,
        dx: Math.cos(a),
        dz: Math.sin(a),
        flown: 0,
        id: this.nextId++,
        out: false,
        spent: false,
      });
    }
  }

  /** The globe is done: no more volleys, and the needles in the air melt. */
  calm(): void {
    this.needles.length = 0;
    for (const t of this.trees) this.thaw(t, 'calm');
  }
}

import { DT } from '../../core/loop';
import type { Rng } from '../../core/rng';
import { passableMask } from '../../nav/reach';
import { TileFlag } from '../../world/grid';
import { edgeOpen, heightAt, openFrom } from '../../world/height';
import type { Obstacle, Point, WorldData } from '../../world/types';

/** The penguins come once the elf has gathered this many points of cheer. */
export const ARRIVE_POINTS = 10;
export const PENGUINS = 3;
/**
 * Quiet ticks before they come: longer than the Grinch's hands take to close in (SHAKE_WARN), so
 * points that also bring a shake bring the shake first, and it wakes the penguins.
 */
export const ARRIVE_DELAY = 60;
/** They come from this many steps away, over ground the elf can walk. */
export const ARRIVE_MIN = 8;
export const ARRIVE_MAX = 12;
/** On a small pillar with less way than that: from its far side, at least this many steps off. */
const ARRIVE_CLOSE = 3;
/** They never attack in their first moments, however close they came from. */
export const ARRIVE_GRACE = 90;
/** Of those they climb out of the snow and cry this long, then come sliding on their bellies. */
export const EMERGE_TICKS = 24;
const ARRIVE_SPEED = 4.5;
/** Steps from the elf at which they get up again. */
const ARRIVE_STOP = 4;
/** m/s: slower than the elf (4 m/s), so he can outrun them. The chick lags behind. */
export const PENGUIN_SPEED = 2.6;
const SPEEDS = [PENGUIN_SPEED, PENGUIN_SPEED, 2.2] as const;
/** Deep snow under them or under the elf slows them as much as him, so he still gets away. */
export const DEEP_PACE = 0.5;
/** They stop this close to the elf, and peck him from within PECK_REACH. */
const STOP_AT = 0.75;
export const PECK_REACH = 1;
/** A penguin leans back this long before it pecks: stepping away saves the elf. */
export const WINDUP_TICKS = 30;
/** After an attack the whole flock waits this long. */
export const COOLDOWN_TICKS = 3 * 60;
/** m/s: a peck shoves the elf away. */
export const PECK_PUSH = 4;

/** On ice, from this far, a penguin throws itself on its belly and shoots at the elf. */
const SLIDE_MIN = 2.2;
const SLIDE_MAX = 6;
/** Between attacks on the ice they back off this far, to have room for the next slide. */
const RUN_UP = 3.6;
/** It gets ready this long, aiming; in the last SLIDE_LOCK ticks the aim no longer moves. */
export const READY_TICKS = 36;
export const SLIDE_LOCK = 12;
/** m/s at the start, and m/s² lost on ice and on snow. It never turns. */
export const SLIDE_SPEED = 7.5;
const ICE_DRAG = 4.5;
const SNOW_DRAG = 14;
const SLIDE_STOP = 1;
const SLIDE_REACH = 0.72;
/** Metres of ice ahead of a penguin on which its slide can still reach the elf. */
export const SLIDE_LENGTH = (SLIDE_SPEED ** 2 - SLIDE_STOP ** 2) / (2 * ICE_DRAG) + SLIDE_REACH;
/** m/s and ticks: it bowls the elf over, but costs no heart. */
export const SLIDE_PUSH = 5;
export const SLIDE_STUN = 30;
/** Ticks to get back on its feet. */
export const RISE_TICKS = 36;

/** The gift costs a quarter of the gathered points (rounded up). */
const GIFT_SHARE = 4;
/** Ticks of joy after the gift; then they play around the elf. */
export const JOY_TICKS = 150;
const PLAY_SPEED = 1.8;
const GLIDE_SPEED = 3.4;
const PLAY_MIN = 2;
const PLAY_MAX = 6;
const REST_TICKS = [50, 200] as const;
const STUCK_TICKS = 45;
/** Friends step aside for the elf. */
const ELF_ROOM = 0.9;

/** Metres the penguins keep between each other, and off obstacles. */
const SPACING = 0.65;
const BODY_RADIUS = 0.3;
/** Metres between the points at which a straight line over the ground is checked. */
const LINE_STEP = 0.2;
/** The way to the elf is looked up when he changes tile, and at least this often. */
const REROUTE_TICKS = 30;
/** Like Simulation.nearbyAction: a full terrace above or below is out of reach. */
const LEVEL = 0.6;

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Points the gift takes from the `points` gathered: a part of them, at least one. */
export function giftCost(points: number): number {
  return Math.ceil(points / GIFT_SHARE);
}

/** 'friends' after the gift; 'quiet' when the globe was finished without one. */
export type FlockState = 'away' | 'attacking' | 'friends' | 'quiet';
export type PenguinMode =
  'emerge' | 'arrive' | 'walk' | 'ready' | 'slide' | 'rise' | 'joy' | 'rest';

export interface Penguin extends Point {
  prevX: number;
  prevZ: number;
  mode: PenguinMode;
  /** Ticks in this mode. */
  t: number;
  /** Where a slide goes, and how fast. */
  dirX: number;
  dirZ: number;
  speed: number;
}

export interface Hit {
  kind: 'peck' | 'slide';
  vx: number;
  vz: number;
}

interface Elf extends Point {
  readonly y: number;
}

/** What a penguin at play is up to: the way to the spot it picked, or a rest. */
interface Play {
  /** Where it stood STUCK_TICKS ago: no further on, it gives up on the spot. */
  mark: Point;
  steps: Int32Array;
  to: Point | null;
  rest: number;
}

/**
 * „Pikti pingvinai“: Santa forgot them, so three penguins chase the elf, peck him and slide into
 * him until he gives them a gift, a part of the points he gathered. Then they are his friends.
 */
export class Flock {
  readonly penguins: Penguin[] = [];
  points = 0;
  /** Points the gift cost. */
  given = 0;
  /** The Grinch shakes the globe: nobody attacks, and nobody comes. */
  private shaken = false;
  private quiet = 0;
  private stateNow: FlockState = 'away';
  /** Per tile, steps to the elf over walkable ground (-1: no way). */
  private steps: Int32Array;
  private elfTile = -1;
  private route = 0;
  private windup = 0;
  private cooldown = 0;
  private pecking = 0;
  private slideHit = false;
  private obstacles: readonly Obstacle[] = [];
  private readonly plays: Play[] = [];

  constructor(
    private readonly world: WorldData,
    private readonly rng: Rng,
    /** Whether the snow at a point is deep. */
    private readonly deep: (p: Point) => boolean = () => false,
  ) {
    this.steps = new Int32Array(world.grid.flags.length).fill(-1);
  }

  get state(): FlockState {
    return this.stateNow;
  }

  /** The penguin about to peck and how far it has leaned back (0..1); null when none is. */
  get winding(): { index: number; k: number } | null {
    return this.windup > 0 ? { index: this.pecking, k: this.windup / WINDUP_TICKS } : null;
  }

  /** The penguin nearest to the elf, -1 while there are none. */
  nearest(elf: Point, among: (p: Penguin) => boolean = () => true): number {
    let best = -1;
    let bestD = Infinity;
    this.penguins.forEach((p, i) => {
      const d = Math.hypot(p.x - elf.x, p.z - elf.z);
      if (d >= bestD || !among(p)) return;
      best = i;
      bestD = d;
    });
    return best;
  }

  onIce(p: Point): boolean {
    return this.icy(this.world.grid.worldToIndex(p.x, p.z));
  }

  /** The elf gives them the gift: the attack is over and they are friends. */
  give(): void {
    if (this.stateNow !== 'attacking') return;
    this.given = giftCost(this.points);
    this.points -= this.given;
    this.settle('friends');
    for (const p of this.penguins) this.turn(p, 'joy');
  }

  /** The globe is done: no more attacks. */
  calm(): void {
    if (this.stateNow === 'friends') return;
    this.settle('quiet');
    for (const p of this.penguins) this.turn(p, 'rest');
  }

  /** The Grinch has begun to shake the globe, or it has settled. */
  shake(on: boolean): void {
    this.shaken = on;
    this.quiet = 0;
    this.windup = 0;
    if (!on) this.cooldown = Math.max(this.cooldown, ARRIVE_DELAY);
    for (const p of this.penguins) if (p.mode === 'ready') this.turn(p, 'walk');
  }

  /** The elf is back at the start: they take a breath before the next attack. */
  rest(): void {
    this.windup = 0;
    this.cooldown = Math.max(this.cooldown, COOLDOWN_TICKS);
  }

  private settle(state: FlockState): void {
    this.stateNow = state;
    this.windup = 0;
    for (const p of this.penguins) this.stand(p);
  }

  private stand(p: Penguin): void {
    p.prevX = p.x;
    p.prevZ = p.z;
  }

  private turn(p: Penguin, mode: PenguinMode): void {
    p.mode = mode;
    p.t = 0;
  }

  /** One tick; the hit on the elf when a penguin reaches him. */
  step(elf: Elf, obstacles: readonly Obstacle[]): Hit | null {
    this.obstacles = obstacles;
    if (this.stateNow === 'quiet') return null;
    if (this.stateNow === 'away') {
      if (this.points < ARRIVE_POINTS || this.shaken || ++this.quiet < ARRIVE_DELAY) return null;
      this.reroute(elf);
      this.arrive();
      return null;
    }
    for (const p of this.penguins) {
      this.stand(p);
      p.t++;
    }
    if (this.stateNow === 'friends') {
      this.penguins.forEach((p, i) => {
        this.play(p, i, elf);
      });
      this.spread(elf);
      return null;
    }
    this.reroute(elf);
    const hits = this.penguins.map((p, i) => this.move(p, i, elf));
    this.spread(null);
    return hits.find((h) => h !== null) ?? this.attack(elf);
  }

  private move(p: Penguin, i: number, elf: Elf): Hit | null {
    switch (p.mode) {
      case 'emerge':
        if (p.t >= EMERGE_TICKS) this.turn(p, 'arrive');
        return null;
      case 'arrive': {
        const left = this.steps[this.world.grid.worldToIndex(p.x, p.z)] ?? -1;
        if (left <= ARRIVE_STOP || p.t >= ARRIVE_GRACE - EMERGE_TICKS) this.turn(p, 'rise');
        else this.follow(p, elf, this.steps, ARRIVE_SPEED, 0);
        return null;
      }
      case 'ready':
        this.aim(p, elf);
        return null;
      case 'slide':
        return this.slide(p, elf);
      case 'rise':
        if (p.t >= RISE_TICKS) this.turn(p, 'walk');
        return null;
      default: {
        if (this.shaken) return null;
        const pace = this.deep(p) || this.deep(elf) ? DEEP_PACE : 1;
        const speed = (SPEEDS[i] ?? PENGUIN_SPEED) * pace;
        const d = Math.hypot(elf.x - p.x, elf.z - p.z);
        if (this.cooldown > 0 && d < RUN_UP + 0.3 && this.onIce(p) && this.onIce(elf)) {
          if (d < RUN_UP && d > 1e-6) {
            const away = { x: p.x + (p.x - elf.x) / d, z: p.z + (p.z - elf.z) / d };
            if (this.onIce(away)) this.go(p, away, speed * DT);
          }
          return null;
        }
        // Straight at him over open ground, along the tiles around anything else.
        if (this.clear(p, elf, false)) this.go(p, elf, Math.min(speed * DT, d - STOP_AT));
        else this.follow(p, elf, this.steps, speed, STOP_AT);
        return null;
      }
    }
  }

  /** The flock attacks one at a time: a slide over the ice from afar, a peck from close by. */
  private attack(elf: Elf): Hit | null {
    if (this.shaken || this.penguins.some((p) => p.mode === 'ready' || p.mode === 'slide')) {
      return null;
    }
    if (this.cooldown > 0) {
      this.cooldown--;
      return null;
    }
    const walking = (p: Penguin) => p.mode === 'walk';
    if (this.windup === 0) {
      this.pecking = this.nearest(elf, walking);
      const i = this.nearest(elf, (p) => walking(p) && this.canSlide(p, elf));
      const p = this.penguins[i];
      const near = this.penguins[this.pecking];
      if (p && !(near && this.reaches(near, elf, PECK_REACH))) {
        this.turn(p, 'ready');
        return null;
      }
    }
    const p = this.penguins[this.pecking];
    if (!p || !this.reaches(p, elf, PECK_REACH)) {
      this.windup = 0;
      return null;
    }
    if (++this.windup < WINDUP_TICKS) return null;
    this.windup = 0;
    this.cooldown = COOLDOWN_TICKS;
    const dx = elf.x - p.x;
    const dz = elf.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-6) return { kind: 'peck', vx: PECK_PUSH, vz: 0 };
    return { kind: 'peck', vx: (dx / d) * PECK_PUSH, vz: (dz / d) * PECK_PUSH };
  }

  private canSlide(p: Penguin, elf: Elf): boolean {
    const d = Math.hypot(elf.x - p.x, elf.z - p.z);
    return d >= SLIDE_MIN && d <= SLIDE_MAX && this.clear(p, elf, true);
  }

  private aim(p: Penguin, elf: Elf): void {
    if (p.t <= READY_TICKS - SLIDE_LOCK) {
      const dx = elf.x - p.x;
      const dz = elf.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-6) {
        p.dirX = dx / d;
        p.dirZ = dz / d;
      }
      // He left the ice, or something stands between them: it gets up again.
      if (!this.clear(p, elf, true)) this.turn(p, 'walk');
      return;
    }
    if (p.t < READY_TICKS) return;
    this.turn(p, 'slide');
    p.speed = SLIDE_SPEED;
    this.slideHit = false;
  }

  /** Straight on until it runs out of speed or into something; then the flock takes a breath. */
  private slide(p: Penguin, elf: Elf): Hit | null {
    const drag = this.onIce(p) ? ICE_DRAG : SNOW_DRAG;
    p.speed -= drag * DT;
    const x = p.x + p.dirX * p.speed * DT;
    const z = p.z + p.dirZ * p.speed * DT;
    const blocked = this.obstacles.some((o) => {
      const d = Math.hypot(x - o.x, z - o.z);
      return d < o.r + BODY_RADIUS && d < Math.hypot(p.x - o.x, p.z - o.z);
    });
    if (p.speed <= SLIDE_STOP || blocked || !this.moveTo(p, x, z)) {
      this.turn(p, 'rise');
      this.cooldown = COOLDOWN_TICKS;
      return null;
    }
    if (this.slideHit || this.shaken || !this.reaches(p, elf, SLIDE_REACH)) return null;
    this.slideHit = true;
    return { kind: 'slide', vx: p.dirX * SLIDE_PUSH, vz: p.dirZ * SLIDE_PUSH };
  }

  /** Friends: a while of joy, then little trips around the elf, gliding over the ice. */
  private play(p: Penguin, i: number, elf: Elf): void {
    if (p.mode === 'joy') {
      if (p.t < JOY_TICKS) return;
      this.turn(p, 'rest');
      this.plays[i] = {
        mark: { x: p.x, z: p.z },
        steps: new Int32Array(0),
        to: null,
        rest: i * 25,
      };
    }
    const play = this.plays[i];
    if (!play) return;
    if (!play.to) {
      if (p.t < play.rest) return;
      this.elfTile = -1;
      this.reroute(elf);
      const { grid } = this.world;
      const spots = grid.indices((k) => {
        const n = this.steps[k] ?? -1;
        return n >= PLAY_MIN && n <= PLAY_MAX;
      });
      const here = grid.worldToIndex(p.x, p.z);
      const target = spots.length > 0 ? this.rng.pick(spots) : -1;
      const steps = target < 0 ? null : this.field(target);
      if (!steps || target === here) {
        this.turn(p, 'rest');
        play.rest = REST_TICKS[1];
        return;
      }
      play.steps = steps;
      play.to = this.centre(target);
      this.turn(p, 'walk');
    }
    this.follow(p, play.to, play.steps, this.onIce(p) ? GLIDE_SPEED : PLAY_SPEED, 0);
    let stuck = false;
    if (p.t % STUCK_TICKS === 0) {
      stuck = p.t > 0 && Math.hypot(p.x - play.mark.x, p.z - play.mark.z) < 0.3;
      play.mark = { x: p.x, z: p.z };
    }
    if (!stuck && Math.hypot(play.to.x - p.x, play.to.z - p.z) > 0.1) return;
    play.to = null;
    play.rest = this.rng.int(REST_TICKS[0], REST_TICKS[1]);
    this.turn(p, 'rest');
  }

  private reaches(p: Point, elf: Elf, reach: number): boolean {
    return (
      Math.hypot(elf.x - p.x, elf.z - p.z) <= reach &&
      Math.abs(heightAt(this.world, p.x, p.z) - elf.y) < LEVEL
    );
  }

  /** Whether a penguin can go straight from `a` to `b` (`onIce`: over nothing but ice). */
  private clear(a: Point, b: Point, onIce: boolean): boolean {
    const { grid } = this.world;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / LINE_STEP));
    let from = grid.worldToIndex(a.x, a.z);
    if (onIce && !this.icy(from)) return false;
    for (let k = 1; k <= n; k++) {
      const to = grid.worldToIndex(a.x + (dx * k) / n, a.z + (dz * k) / n);
      if (to === from) continue;
      if (!this.firm(to) || !openFrom(this.world, from, to) || (onIce && !this.icy(to)))
        return false;
      from = to;
    }
    const length = dx * dx + dz * dz;
    return this.obstacles.every((o) => {
      const k = length > 0 ? ((o.x - a.x) * dx + (o.z - a.z) * dz) / length : 0;
      // An obstacle at its back is not in its way.
      if (k <= 0) return true;
      const at = Math.min(1, k);
      return Math.hypot(a.x + dx * at - o.x, a.z + dz * at - o.z) >= o.r + BODY_RADIUS;
    });
  }

  /** One tick along the tiles that `steps` counts down on; straight at `goal` from the last one. */
  private follow(p: Penguin, goal: Point, steps: Int32Array, speed: number, stopAt: number): void {
    const { grid } = this.world;
    const i = grid.worldToIndex(p.x, p.z);
    const n = steps[i] ?? -1;
    if (n < 0) {
      this.go(p, this.wayBack(p, i, steps), speed * DT);
      return;
    }
    let to = goal;
    let left = Math.hypot(goal.x - p.x, goal.z - p.z) - stopAt;
    if (n > 1) {
      const t = grid.pos(i);
      const side = SIDES.find(
        ([dx, dz]) =>
          edgeOpen(this.world, i, dx, dz) && steps[grid.idx(t.x + dx, t.z + dz)] === n - 1,
      );
      if (!side) return;
      to = grid.tileCenter(t.x + side[0], t.z + side[1]);
      left = Infinity;
    }
    this.go(p, to, Math.min(speed * DT, left));
  }

  /** From a tile too close to an obstacle to count as a way: the centre of the best one beside it. */
  private wayBack(p: Penguin, i: number, steps: Int32Array): Point {
    const { grid } = this.world;
    const t = grid.pos(i);
    let best = -1;
    for (const [dx, dz] of SIDES) {
      if (!grid.inGlobe(t.x + dx, t.z + dz) || !edgeOpen(this.world, i, dx, dz)) continue;
      const j = grid.idx(t.x + dx, t.z + dz);
      const n = steps[j] ?? -1;
      if (n < 0 || (best >= 0 && n >= (steps[best] ?? 0))) continue;
      if (this.clear(p, this.centre(j), false)) best = j;
    }
    return best < 0 ? p : this.centre(best);
  }

  private go(p: Penguin, to: Point, move: number): void {
    const d = Math.hypot(to.x - p.x, to.z - p.z);
    const k = Math.min(move, d);
    if (k <= 0 || d < 1e-6) return;
    this.moveTo(p, p.x + ((to.x - p.x) / d) * k, p.z + ((to.z - p.z) / d) * k);
  }

  /** Penguins do not stand in each other, nor in rocks and trees, nor friends in the elf. */
  private spread(elf: Point | null): void {
    const loose = this.penguins.filter((p) => p.mode !== 'slide');
    loose.forEach((a, i) => {
      for (const b of loose.slice(i + 1)) {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= SPACING) continue;
        const push = Math.min((SPACING - d) / 2, PENGUIN_SPEED * DT);
        const ux = d > 1e-6 ? dx / d : 1;
        const uz = d > 1e-6 ? dz / d : 0;
        this.moveTo(a, a.x - ux * push, a.z - uz * push);
        this.moveTo(b, b.x + ux * push, b.z + uz * push);
      }
    });
    for (const p of loose) {
      if (elf && p.mode !== 'joy') {
        const d = Math.hypot(p.x - elf.x, p.z - elf.z);
        if (d < ELF_ROOM && d > 1e-6) {
          // Partly sideways, so they walk round him instead of up against him.
          const push = Math.min(ELF_ROOM - d, PENGUIN_SPEED * DT) / d;
          const ux = p.x - elf.x;
          const uz = p.z - elf.z;
          this.moveTo(p, p.x + (ux - uz) * push, p.z + (uz + ux) * push);
        }
      }
      for (const o of this.obstacles) {
        const d = Math.hypot(p.x - o.x, p.z - o.z);
        const min = o.r + BODY_RADIUS;
        if (d >= min || d < 1e-6) continue;
        this.moveTo(p, o.x + ((p.x - o.x) / d) * min, o.z + ((p.z - o.z) / d) * min);
      }
    }
  }

  /** Never over a cliff, a rail, a hole or ice that may break. */
  private moveTo(p: Penguin, x: number, z: number): boolean {
    const { grid } = this.world;
    const to = grid.worldToIndex(x, z);
    const from = grid.worldToIndex(p.x, p.z);
    if (!this.firm(to) || !openFrom(this.world, from, to)) return false;
    p.x = x;
    p.z = z;
    return true;
  }

  private firm(i: number): boolean {
    const { grid } = this.world;
    return i >= 0 && grid.has(i, TileFlag.Walkable) && !grid.has(i, TileFlag.Fragile);
  }

  private icy(i: number): boolean {
    const { grid } = this.world;
    return i >= 0 && (grid.has(i, TileFlag.Ice) || grid.has(i, TileFlag.Slippery));
  }

  private centre(i: number): Point {
    const p = this.world.grid.pos(i);
    return this.world.grid.tileCenter(p.x, p.z);
  }

  private arrive(): void {
    const { grid } = this.world;
    const steps = (i: number) => this.steps[i] ?? -1;
    const tiles = grid.indices((i) => steps(i) >= ARRIVE_CLOSE && steps(i) <= ARRIVE_MAX);
    let near = tiles.filter((i) => steps(i) >= ARRIVE_MIN);
    if (near.length < PENGUINS) {
      near = [...tiles].sort((a, b) => steps(b) - steps(a) || a - b).slice(0, PENGUINS);
    }
    // No room at all: they wait until he walks on.
    if (near.length < PENGUINS) return;
    const first = this.centre(this.rng.pick(near));
    const spots = near
      .map((i) => this.centre(i))
      .sort(
        (a, b) =>
          Math.hypot(a.x - first.x, a.z - first.z) - Math.hypot(b.x - first.x, b.z - first.z),
      )
      .slice(0, PENGUINS);
    for (const { x, z } of spots) {
      this.penguins.push({
        x,
        z,
        prevX: x,
        prevZ: z,
        mode: 'emerge',
        t: 0,
        dirX: 0,
        dirZ: 1,
        speed: 0,
      });
    }
    this.cooldown = ARRIVE_GRACE;
    this.stateNow = 'attacking';
  }

  private reroute(elf: Point): void {
    const start = this.world.grid.worldToIndex(elf.x, elf.z);
    if (start === this.elfTile && --this.route > 0) return;
    this.elfTile = start;
    this.route = REROUTE_TICKS;
    this.steps = this.field(start);
  }

  /** Breadth-first steps out from a tile, over edges walked towards it. */
  private field(start: number): Int32Array {
    const { grid } = this.world;
    const steps = new Int32Array(grid.flags.length).fill(-1);
    if (start < 0) return steps;
    const passable = passableMask(grid, this.obstacles);
    steps[start] = 0;
    const queue = [start];
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q] ?? start;
      const p = grid.pos(i);
      for (const [dx, dz] of SIDES) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (steps[j] !== -1 || !passable[j] || !this.firm(j)) continue;
        if (!edgeOpen(this.world, j, -dx, -dz)) continue;
        steps[j] = (steps[i] ?? 0) + 1;
        queue.push(j);
      }
    }
    return steps;
  }
}

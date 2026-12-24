import { DT } from '../../core/loop';
import type { Rng } from '../../core/rng';
import { passableMask } from '../../nav/reach';
import { TileFlag } from '../../world/grid';
import { edgeOpen } from '../../world/height';
import { PLAYER_RADIUS } from '../../sim/simulation';
import type { Obstacle, Point, WorldData } from '../../world/types';

/** The dog comes out of the forest 20 s into the globe. */
export const ENTER_TICKS = 20 * 60;
/** It only steals from an elf who has stood still this long… */
export const STILL_TICKS = 3 * 60;
/** …and crouches, ready, at least this long within reach first (the warning). */
export const READY_TICKS = 60;
/** Grabbing the boot and the playful hop before it runs off. */
export const GRAB_TICKS = 30;
/** After the boot is back: this long of play nearby, never chasing. */
export const REST_TICKS = 90 * 60;
/** Then it sniffs its way back to the trail and cannot steal for this long. */
export const SETTLE_TICKS = 5 * 60;
/** The first part of the rest: it stands, wags and looks at the elf. */
export const HAPPY_TICKS = 2 * 60;
/** It comes out, or changes place unseen, at least this far (m) from the elf as the crow flies. */
export const OUT_OF_SIGHT = 9;
/** Steps from the elf it comes out at: well under MAX_LAG, so it arrives sniffing, not running. */
const ENTER_MIN = 10;
const ENTER_MAX = 12;
/** Without a way to the elf it stands and looks for one again this often. */
export const RETRY_TICKS = 60;
/** m/s along the footprints; never more than MAX_LAG behind, catching up faster. */
export const TRAIL_SPEED = 1.5;
export const CATCH_UP_SPEED = 4.5;
export const MAX_LAG = 14;
export const RUN_SPEED = 5;
/** m/s² it speeds up and slows down with. */
export const ACCEL = 9;
/** m/s it may stop from at once at the end of its way. */
const STOP_SPEED = 0.3;
/** Within this of the standing elf it can grab the boot. */
export const GRAB_REACH = 0.8;
/** Where it drops the boot: this many tiles from the elf over ground he can walk. */
export const AWAY_MIN = 5;
export const AWAY_MAX = 7;
/** Without the boot the elf walks at 80 %. */
export const BOOTLESS = 0.8;
/** Coming this close to the dog or the dropped boot puts the boot back on. */
export const PICKUP_REACH = 1;
/** It sits this far behind the boot it dropped. */
export const BOOT_GAP = 0.45;
/** Trailing, it stops this far behind the elf (along the footprints): just within reach. */
const HEEL = 0.58;
/** m between footprints. */
const PRINT_GAP = 0.25;
/** A jump longer than this (a hop, a respawn) leaves no footprints: it sniffs the way round. */
const JUMP = 1.5;
/** Footprints drawn behind the elf, and how close the dog comes before it has sniffed one. */
const MAX_TRACKS = 56;
const SNIFF_RADIUS = 0.4;
/** While resting: first wander after this, then another every WANDER_EVERY ticks. */
const WANDER_FIRST = HAPPY_TICKS + 30;
const WANDER_EVERY = 7 * 60;
/** Farther than this from the elf while resting, it wanders back towards him. */
const WANDER_LEASH = 5;
/** Tiles it trots off at a time while resting. */
const WANDER_TILES = 4;

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export type DogState = 'away' | 'following' | 'stealing' | 'waiting' | 'resting' | 'calm';
export type DogEvent = 'grab' | 'drop' | 'return';

/** Where the elf is; `held`: he cannot walk now, so his standing still does not count. */
export interface Target extends Point {
  readonly held?: boolean;
}

export interface Footprint extends Point {
  readonly yaw: number;
  /** -1 left foot, 1 right foot. */
  readonly side: number;
  /** The bootless foot: a sock print. */
  readonly sock: boolean;
}

/**
 * „Grinčo šuo“: a dog sniffs along the elf's footprints. Walking keeps it behind; standing still
 * lets it close in, crouch and, after 3 s, grab a boot and run off to drop it nearby. Without it
 * the elf is slower until he comes back to the dog or the boot; then the dog leaves him be for
 * 90 s.
 */
export class Dog {
  private stateNow: DogState = 'away';
  private xNow = 0;
  private zNow = 0;
  private before: Point = { x: 0, z: 0 };
  private bootAt: Point | null = null;
  /** Footprints ahead of the dog, oldest first; the elf stands past the last one. */
  readonly trail: Point[] = [];
  /** Footprints drawn in the snow behind the elf. */
  readonly tracks: Footprint[] = [];
  private path: Point[] = [];
  private last: Point | null = null;
  /** Where the last footprint was left, or where the elf started walking from. */
  private printedAt: Point | null = null;
  private side = 1;
  private still = 0;
  private near = 0;
  private separated = false;
  private speed = 0;
  private nextWander = 0;
  private armedAt = 0;
  /** No way to the elf: it stands and looks again on this tick. */
  private retryAt = Infinity;
  private ticks = 0;
  private readonly at: Record<DogEvent, number> = {
    grab: -Infinity,
    drop: -Infinity,
    return: -Infinity,
  };

  constructor(
    private readonly world: WorldData,
    private readonly rng: Rng,
  ) {}

  get state(): DogState {
    return this.stateNow;
  }
  get x(): number {
    return this.xNow;
  }
  get z(): number {
    return this.zNow;
  }
  /** Where it stood one step ago (the view interpolates). */
  get previous(): Point {
    return this.before;
  }
  /** The boot lying in the snow; null while it is on the elf or in the dog's mouth. */
  get boot(): Point | null {
    return this.bootAt;
  }
  get bootless(): boolean {
    return this.stateNow === 'stealing' || this.stateNow === 'waiting';
  }
  /** m/s it means to move at (it may stop short of that at the end of its way). */
  get pace(): number {
    return this.speed;
  }
  /** Crouched within reach of the standing elf: one more second and the boot is gone. */
  get warning(): boolean {
    return (
      this.stateNow === 'following' && this.near > 0 && this.still >= STILL_TICKS - READY_TICKS
    );
  }

  /** Steps since the event, Infinity if it never happened. */
  since(event: DogEvent): number {
    return this.ticks - this.at[event];
  }

  /** Metres along the footprints from the dog to the elf. */
  lag(elf: Point): number {
    let d = 0;
    let from: Point = { x: this.xNow, z: this.zNow };
    for (const p of this.trail) {
      d += Math.hypot(p.x - from.x, p.z - from.z);
      from = p;
    }
    return d + Math.hypot(elf.x - from.x, elf.z - from.z);
  }

  /** The globe is done: the boot is back on and the dog sits down for good. */
  calm(): void {
    this.stateNow = 'calm';
    this.bootAt = null;
    this.trail.length = this.tracks.length = 0;
    this.path = [];
  }

  /** The world stood still for a while (a scene): the elf's standing starts over. */
  resume(): void {
    this.still = this.near = 0;
  }

  step(elf: Target, obstacles: readonly Obstacle[]): { grabbed: boolean } {
    this.ticks++;
    this.before = { x: this.xNow, z: this.zNow };
    if (this.stateNow === 'away') {
      if (this.ticks >= ENTER_TICKS) this.enter(elf, obstacles);
      return { grabbed: false };
    }
    const moving =
      this.last !== null && Math.hypot(elf.x - this.last.x, elf.z - this.last.z) > 1e-6;
    if (this.stateNow === 'following') {
      if (this.retryAt === Infinity) this.leaveFootprints(elf, obstacles);
      else if (this.ticks >= this.retryAt) this.findWay(elf, obstacles);
    }
    if (this.stateNow === 'following' || this.bootless) this.track(elf);
    this.last = { x: elf.x, z: elf.z };
    if (this.bootless && this.reunited(elf, obstacles)) this.rest();
    switch (this.stateNow) {
      case 'following':
        return { grabbed: this.trailElf(elf, obstacles, moving) };
      case 'stealing':
        this.runOff();
        break;
      case 'resting':
        this.wander(elf, obstacles);
        break;
    }
    return { grabbed: false };
  }

  /** The elf comes back to the dog or to the boot it dropped: he puts it back on. */
  private reunited(elf: Point, obstacles: readonly Obstacle[]): boolean {
    const dog = { x: this.xNow, z: this.zNow };
    const dogDistance = Math.hypot(elf.x - dog.x, elf.z - dog.z);
    // Only a new approach counts, not the elf standing where the dog just grabbed it.
    if (dogDistance > PICKUP_REACH) this.separated = true;
    const toDog = this.separated && dogDistance <= PICKUP_REACH && clear(dog, elf, obstacles);
    const boot = this.bootAt;
    const toBoot =
      boot !== null &&
      Math.hypot(elf.x - boot.x, elf.z - boot.z) <= PICKUP_REACH &&
      clear(boot, elf, obstacles);
    return toDog || toBoot;
  }

  private rest(): void {
    this.stateNow = 'resting';
    this.bootAt = null;
    this.at.return = this.ticks;
    this.nextWander = this.ticks + WANDER_FIRST;
    this.path = [];
    this.speed = 0;
  }

  /** True on the step it grabs the boot. */
  private trailElf(elf: Target, obstacles: readonly Obstacle[], moving: boolean): boolean {
    if (this.retryAt !== Infinity) return false;
    if (moving) this.still = 0;
    else if (!elf.held) this.still++;
    const lag = this.lag(elf);
    this.accelerate(this.braking(lag > MAX_LAG - 1 ? CATCH_UP_SPEED : TRAIL_SPEED, lag - HEEL));
    if (lag > HEEL) this.walk(this.trail, Math.min(lag - HEEL, this.speed * DT), elf);
    const dog = { x: this.xNow, z: this.zNow };
    const close =
      !moving &&
      this.ticks >= this.armedAt &&
      Math.hypot(elf.x - dog.x, elf.z - dog.z) < GRAB_REACH &&
      clear(dog, elf, obstacles);
    if (!close) this.near = 0;
    else if (!elf.held) this.near++;
    // Warned on its first step within reach: a full READY_TICKS of crouching before the grab.
    if (elf.held || this.still < STILL_TICKS || this.near <= READY_TICKS) return false;
    const path = this.escape(elf, dog, obstacles);
    if (!path) return false;
    this.path = path.reverse();
    this.stateNow = 'stealing';
    this.separated = false;
    this.at.grab = this.ticks;
    this.near = this.still = this.speed = this.trail.length = 0;
    return true;
  }

  /** The way it runs off, last point first: from where it is and round the elf, if there is room. */
  private escape(elf: Point, dog: Point, obstacles: readonly Obstacle[]): Point[] | null {
    const body = { x: elf.x, z: elf.z, r: PLAYER_RADIUS };
    const round = this.awayFrom(dog, [...obstacles, body]);
    return round && round.length > AWAY_MIN ? round : this.awayFrom(elf, obstacles);
  }

  /** Runs off along its path and drops the boot at the end, sitting just behind it. */
  private runOff(): void {
    if (this.since('grab') < GRAB_TICKS) return;
    const end = this.path.at(-1);
    const left = this.remaining(this.path);
    if (!end || left <= BOOT_GAP + 1e-6) {
      this.bootAt = end ?? { x: this.xNow, z: this.zNow };
      this.at.drop = this.ticks;
      this.stateNow = 'waiting';
      this.speed = 0;
      return;
    }
    this.accelerate(this.braking(RUN_SPEED, left - BOOT_GAP));
    this.walk(this.path, Math.min(this.speed * DT, left - BOOT_GAP));
  }

  /** Plays near the elf: wags first, then trots about; after REST_TICKS back to the trail. */
  private wander(elf: Point, obstacles: readonly Obstacle[]): void {
    if (this.since('return') >= REST_TICKS) {
      this.follow(elf, obstacles);
      return;
    }
    if (this.ticks >= this.nextWander) {
      const far = Math.hypot(elf.x - this.xNow, elf.z - this.zNow) > WANDER_LEASH;
      const route = far
        ? this.pathTo(elf, this, obstacles)
        : this.awayFrom(this, obstacles, 2, WANDER_TILES)?.reverse();
      this.path = route?.slice(0, WANDER_TILES) ?? [];
      this.nextWander = this.ticks + WANDER_EVERY;
    }
    if (this.path.length === 0) return;
    this.accelerate(this.braking(TRAIL_SPEED, this.remaining(this.path)));
    this.walk(this.path, this.speed * DT);
  }

  private accelerate(target: number): void {
    const step = ACCEL * DT;
    this.speed += Math.max(-step, Math.min(step, target - this.speed));
  }

  /** The speed it can still stop from within `left` metres, capped at `cruise`. */
  private braking(cruise: number, left: number): number {
    // A little under ACCEL, so the speed (changing ACCEL per second at most) keeps up with it.
    return Math.min(cruise, Math.sqrt(1.6 * ACCEL * Math.max(0, left)) + STOP_SPEED);
  }

  private remaining(points: readonly Point[]): number {
    let d = 0;
    let from: Point = { x: this.xNow, z: this.zNow };
    for (const p of points) {
      d += Math.hypot(p.x - from.x, p.z - from.z);
      from = p;
    }
    return d;
  }

  private track(elf: Point): void {
    // Not the previous step's position: one step is shorter than PRINT_GAP, so no print would start.
    const last = (this.printedAt ??= { x: elf.x, z: elf.z });
    const dx = elf.x - last.x;
    const dz = elf.z - last.z;
    const d = Math.hypot(dx, dz);
    if (d > JUMP) this.tracks.length = 0;
    if (d >= PRINT_GAP) this.printedAt = { x: elf.x, z: elf.z };
    if (d >= PRINT_GAP && d <= JUMP) {
      this.side *= -1;
      this.tracks.push({
        x: elf.x,
        z: elf.z,
        yaw: Math.atan2(dx, dz),
        side: this.side,
        sock: this.bootless && this.side === -1,
      });
      if (this.tracks.length > MAX_TRACKS) this.tracks.shift();
    }
    // The dog sniffs up the prints it reaches.
    for (
      let p = this.tracks[0];
      p && Math.hypot(p.x - this.xNow, p.z - this.zNow) <= SNIFF_RADIUS;
      p = this.tracks[0]
    ) {
      this.tracks.shift();
    }
  }

  private enter(elf: Point, obstacles: readonly Obstacle[]): void {
    const scent = this.awayFrom(elf, obstacles, ENTER_MIN, ENTER_MAX, (i) => {
      const c = this.centre(i);
      const d = Math.hypot(c.x - elf.x, c.z - elf.z);
      // In a forest that winds too tightly for OUT_OF_SIGHT: as far off as there is.
      if (d < OUT_OF_SIGHT) return d;
      return OUT_OF_SIGHT + (this.atForestEdge(i) ? 1 : 0);
    });
    const start = scent?.[0];
    if (!scent || !start) return;
    this.xNow = start.x;
    this.zNow = start.z;
    this.before = { ...start };
    this.speed = TRAIL_SPEED;
    this.armedAt = this.ticks;
    this.trail.splice(0, this.trail.length, ...scent.slice(1));
    this.last = { x: elf.x, z: elf.z };
    this.stateNow = 'following';
    this.retryAt = Infinity;
  }

  private centre(i: number): Point {
    const p = this.world.grid.pos(i);
    return this.world.grid.tileCenter(p.x, p.z);
  }

  /** Ground beside trees, rock or the rim: where a dog comes out of the forest. */
  private atForestEdge(i: number): boolean {
    const { grid } = this.world;
    const p = grid.pos(i);
    return SIDES.some(
      ([dx, dz]) =>
        !grid.inGlobe(p.x + dx, p.z + dz) ||
        !grid.has(grid.idx(p.x + dx, p.z + dz), TileFlag.Walkable),
    );
  }

  /** Sniffs out a way to the elf from where it stands. */
  private findWay(elf: Point, obstacles: readonly Obstacle[]): void {
    const way = this.pathTo(elf, this, obstacles);
    if (way) {
      this.trail.splice(0, this.trail.length, ...way);
      this.retryAt = Infinity;
    } else this.loseWay(elf, obstacles);
  }

  /** No way to the elf: it comes out elsewhere if he cannot see it vanish, else waits for one. */
  private loseWay(elf: Point, obstacles: readonly Obstacle[]): void {
    this.trail.length = 0;
    this.speed = this.still = this.near = 0;
    this.retryAt = this.ticks + RETRY_TICKS;
    if (Math.hypot(elf.x - this.xNow, elf.z - this.zNow) >= OUT_OF_SIGHT) {
      this.enter(elf, obstacles);
    }
  }

  /** Back to the trail after the rest, sniffing its way to the elf first. */
  private follow(elf: Point, obstacles: readonly Obstacle[]): void {
    this.findWay(elf, obstacles);
    this.stateNow = 'following';
    this.armedAt = this.ticks + SETTLE_TICKS;
    this.still = this.near = 0;
    this.tracks.length = 0;
    this.printedAt = null;
  }

  private leaveFootprints(elf: Point, obstacles: readonly Obstacle[]): void {
    const prev = this.last ?? elf;
    const moved = Math.hypot(elf.x - prev.x, elf.z - prev.z);
    if (moved > JUMP) {
      const tail = this.trail.at(-1) ?? { x: this.xNow, z: this.zNow };
      const way = this.pathTo(elf, tail, obstacles);
      if (way) this.trail.push(...way);
      else this.loseWay(elf, obstacles);
      return;
    }
    const lastPrint = this.trail.at(-1) ?? { x: this.xNow, z: this.zNow };
    if (Math.hypot(elf.x - lastPrint.x, elf.z - lastPrint.z) >= PRINT_GAP) {
      this.trail.push({ x: elf.x, z: elf.z });
    }
  }

  /**
   * Moves `step` metres along `points`, dropping each one reached; then on towards `end` if given.
   * True once the last point is reached.
   */
  private walk(points: Point[], step: number, end?: Point): boolean {
    let left = step;
    while (left > 0) {
      const to = points[0] ?? end;
      if (!to) return true;
      const d = Math.hypot(to.x - this.xNow, to.z - this.zNow);
      if (d <= left) {
        this.xNow = to.x;
        this.zNow = to.z;
        left -= d;
        if (points.length === 0) return true;
        points.shift();
        continue;
      }
      this.xNow += ((to.x - this.xNow) / d) * left;
      this.zNow += ((to.z - this.zNow) / d) * left;
      return false;
    }
    return points.length === 0 && !end;
  }

  /**
   * A tile AWAY_MIN–AWAY_MAX steps from the elf over ground he can walk (the farthest if none),
   * with the tile centres from there back to him. Of those, one `rank` puts highest.
   */
  private awayFrom(
    elf: Point,
    obstacles: readonly Obstacle[],
    min = AWAY_MIN,
    max = AWAY_MAX,
    rank: (i: number) => number = () => 0,
  ): Point[] | null {
    const search = this.search(elf, obstacles);
    if (!search) return null;
    const { grid } = this.world;
    const open = (i: number) =>
      !grid.has(i, TileFlag.Fragile) && !this.world.heights?.rails[i] && search.steps[i] !== -1;
    const reached = search.order.filter(open);
    const band = reached.filter((i) => {
      const n = search.steps[i] ?? -1;
      return n >= min && n <= max;
    });
    const far = reached.at(-1);
    const best = Math.max(...band.map(rank));
    const at = band.length > 0 ? this.rng.pick(band.filter((i) => rank(i) === best)) : far;
    return at === undefined ? null : search.back(at);
  }

  /** Tile centres from `from` to the elf, ending at him; null when he cannot be reached from it. */
  private pathTo(elf: Point, from: Point, obstacles: readonly Obstacle[]): Point[] | null {
    const search = this.search(elf, obstacles);
    const { grid } = this.world;
    const i = grid.worldToIndex(from.x, from.z);
    if (!search || i < 0) return null;
    const end = { x: elf.x, z: elf.z };
    if (search.steps[i] !== -1) return [...search.back(i).slice(1), end];
    // Beside an obstacle its own tile does not count as walkable: leave by the nearest open side.
    const p = grid.pos(i);
    const exit = SIDES.filter(
      ([dx, dz]) =>
        edgeOpen(this.world, i, dx, dz) &&
        search.steps[grid.idx(p.x + dx, p.z + dz)] !== -1 &&
        clear(from, grid.tileCenter(p.x + dx, p.z + dz), obstacles),
    )
      .map(([dx, dz]) => grid.idx(p.x + dx, p.z + dz))
      .sort((a, b) => (search.steps[a] ?? 0) - (search.steps[b] ?? 0))[0];
    return exit === undefined ? null : [...search.back(exit), end];
  }

  /** Breadth-first over ground the elf can walk, out from his tile. */
  private search(
    elf: Point,
    obstacles: readonly Obstacle[],
  ): { steps: Int32Array; order: number[]; back: (i: number) => Point[] } | null {
    const { grid } = this.world;
    const start = grid.worldToIndex(elf.x, elf.z);
    if (start < 0) return null;
    const passable = passableMask(grid, obstacles);
    const beside = !passable[start];
    passable[start] = 1;
    const steps = new Int32Array(grid.flags.length).fill(-1);
    const parent = new Int32Array(grid.flags.length).fill(-1);
    steps[start] = 0;
    const order = [start];
    // Beside an obstacle the centre of the elf's tile may be inside it: he stands clear of it.
    const centre = (i: number): Point => {
      const p = grid.pos(i);
      return beside && i === start ? { x: elf.x, z: elf.z } : grid.tileCenter(p.x, p.z);
    };
    for (let q = 0; q < order.length; q++) {
      const i = order[q] ?? start;
      const p = grid.pos(i);
      for (const [dx, dz] of SIDES) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (steps[j] !== -1 || !passable[j] || !edgeOpen(this.world, j, -dx, -dz)) continue;
        if (beside && i === start && !clear(elf, centre(j), obstacles)) continue;
        steps[j] = (steps[i] ?? 0) + 1;
        parent[j] = i;
        order.push(j);
      }
    }
    const back = (i: number): Point[] => {
      const out: Point[] = [];
      for (let k = i; k !== -1; k = parent[k] ?? -1) out.push(centre(k));
      return out;
    };
    return { steps, order, back };
  }
}

/** No obstacle stands between a and b (they see each other). */
function clear(a: Point, b: Point, obstacles: readonly Obstacle[]): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = dx * dx + dz * dz || 1;
  return obstacles.every((o) => {
    const t = Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.z - a.z) * dz) / len));
    return Math.hypot(o.x - a.x - t * dx, o.z - a.z - t * dz) >= o.r;
  });
}

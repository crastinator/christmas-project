import { DT } from '../../core/loop';
import type { Rng } from '../../core/rng';
import { passableMask } from '../../nav/reach';
import { TileFlag } from '../../world/grid';
import { edgeOpen } from '../../world/height';
import type { Obstacle, Point, WorldData } from '../../world/types';

/** The dog comes out of the forest 5 s into the globe. */
export const ENTER_TICKS = 5 * 60;
/** m/s while sniffing along the footprints; never more than MAX_LAG behind, catching up faster. */
export const TRAIL_SPEED = 2;
export const CATCH_UP_SPEED = 4.5;
/** Within this of the elf he grabs a boot and runs off with it. */
export const GRAB_REACH = 0.8;
export const RUN_SPEED = 5;
/** Where he drops the boot (or waits after the elf takes it back): this many tiles from the elf. */
export const AWAY_MIN = 10;
export const AWAY_MAX = 14;
/** No farther behind (m along the footprints) than where it comes from. */
export const MAX_LAG = AWAY_MAX;
/** Without the boot the elf walks at 60 %. */
export const BOOTLESS = 0.6;
export const PICKUP_REACH = 1;
/** m between footprints the dog sniffs along. */
export const PRINT_GAP = 0.25;
/** A jump longer than this (a hop, a respawn) leaves no footprints: the dog sniffs the way round. */
const JUMP = 1.5;

export type DogState = 'away' | 'following' | 'stealing' | 'waiting' | 'leaving' | 'calm';

/**
 * „Grinčo šuo“: a dog sniffs along the elf's footprints. Walking keeps it behind; standing still
 * lets it close in. Reaching him, it grabs a boot and runs off to drop it; without it he is slower
 * until he puts it back on.
 */
export class Dog {
  state: DogState = 'away';
  x = 0;
  z = 0;
  /** The boot lying on the ground while `state` is 'waiting' (or calm after dropping it). */
  boot: Point | null = null;
  bootless = false;
  /** Footprints ahead of the dog, oldest first; the elf stands past the last one. */
  readonly trail: Point[] = [];
  /** Where it runs to while stealing or leaving. */
  private path: Point[] = [];
  private last: Point | null = null;
  private ticks = 0;

  constructor(
    private readonly world: WorldData,
    private readonly rng: Rng,
  ) {}

  /** Metres along the footprints from the dog to the elf. */
  lag(elf: Point): number {
    let d = 0;
    let at: Point = { x: this.x, z: this.z };
    for (const p of this.trail) {
      d += Math.hypot(p.x - at.x, p.z - at.z);
      at = p;
    }
    return d + Math.hypot(elf.x - at.x, elf.z - at.z);
  }

  calm(): void {
    if (this.state !== 'waiting') this.state = 'calm';
    this.trail.length = 0;
    this.path = [];
  }

  /** The elf puts the boot back on; the dog trots off and starts sniffing again from afar. */
  takeBack(elf: Point, obstacles: readonly Obstacle[]): void {
    if (!this.bootless || !this.boot) return;
    this.bootless = false;
    this.boot = null;
    if (this.state === 'calm') return;
    this.state = 'leaving';
    this.path = this.awayFrom(elf, obstacles)?.reverse() ?? [];
  }

  step(elf: Point, obstacles: readonly Obstacle[]): { grabbed: boolean } {
    this.ticks++;
    if (this.state === 'away') {
      if (this.ticks >= ENTER_TICKS) this.enter(elf, obstacles);
      return { grabbed: false };
    }
    if (this.state === 'following') this.leaveFootprints(elf, obstacles);
    this.last = { x: elf.x, z: elf.z };
    switch (this.state) {
      case 'following': {
        const speed = this.lag(elf) > MAX_LAG ? CATCH_UP_SPEED : TRAIL_SPEED;
        this.walk(this.trail, speed * DT, elf);
        if (Math.hypot(elf.x - this.x, elf.z - this.z) >= GRAB_REACH) return { grabbed: false };
        this.bootless = true;
        this.state = 'stealing';
        this.trail.length = 0;
        this.path = this.awayFrom(elf, obstacles)?.reverse() ?? [{ x: this.x, z: this.z }];
        return { grabbed: true };
      }
      case 'stealing':
        if (this.walk(this.path, RUN_SPEED * DT)) {
          this.boot = { x: this.x, z: this.z };
          this.state = 'waiting';
        }
        return { grabbed: false };
      case 'leaving':
        if (this.walk(this.path, RUN_SPEED * DT)) this.follow(elf, obstacles);
        return { grabbed: false };
      default:
        return { grabbed: false };
    }
  }

  private enter(elf: Point, obstacles: readonly Obstacle[]): void {
    const scent = this.awayFrom(elf, obstacles);
    const start = scent?.[0];
    if (!scent || !start) return;
    this.x = start.x;
    this.z = start.z;
    this.trail.splice(0, this.trail.length, ...scent.slice(1));
    this.last = { x: elf.x, z: elf.z };
    this.state = 'following';
  }

  private follow(elf: Point, obstacles: readonly Obstacle[]): void {
    this.state = 'following';
    this.trail.splice(0, this.trail.length, ...(this.pathTo(elf, this, obstacles) ?? []));
  }

  private leaveFootprints(elf: Point, obstacles: readonly Obstacle[]): void {
    const prev = this.last ?? elf;
    const moved = Math.hypot(elf.x - prev.x, elf.z - prev.z);
    if (moved > JUMP) {
      const tail = this.trail.at(-1) ?? this;
      const way = this.pathTo(elf, tail, obstacles);
      if (way) this.trail.push(...way);
      else this.enter(elf, obstacles);
      return;
    }
    const lastPrint = this.trail.at(-1) ?? this;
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
      const d = Math.hypot(to.x - this.x, to.z - this.z);
      if (d <= left) {
        this.x = to.x;
        this.z = to.z;
        left -= d;
        if (points.length === 0) return true;
        points.shift();
        continue;
      }
      this.x += ((to.x - this.x) / d) * left;
      this.z += ((to.z - this.z) / d) * left;
      return false;
    }
    return points.length === 0 && !end;
  }

  /**
   * A tile AWAY_MIN–AWAY_MAX steps from the elf over ground he can walk (the farthest if none),
   * with the tile centres from there back to him.
   */
  private awayFrom(elf: Point, obstacles: readonly Obstacle[]): Point[] | null {
    const search = this.search(elf, obstacles);
    if (!search) return null;
    const { grid } = this.world;
    const open = (i: number) =>
      !grid.has(i, TileFlag.Fragile) && !this.world.heights?.rails[i] && search.steps[i] !== -1;
    const reached = search.order.filter(open);
    const band = reached.filter((i) => {
      const n = search.steps[i] ?? -1;
      return n >= AWAY_MIN && n <= AWAY_MAX;
    });
    const far = reached.at(-1);
    const at = band.length > 0 ? this.rng.pick(band) : far;
    return at === undefined ? null : search.back(at);
  }

  /** Tile centres from `from` to the elf, ending at him; null when he cannot be reached from it. */
  private pathTo(elf: Point, from: Point, obstacles: readonly Obstacle[]): Point[] | null {
    const search = this.search(elf, obstacles);
    const i = this.world.grid.worldToIndex(from.x, from.z);
    if (!search || i < 0 || search.steps[i] === -1) return null;
    return [...search.back(i).slice(1), { x: elf.x, z: elf.z }];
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
    passable[start] = 1;
    const steps = new Int32Array(grid.flags.length).fill(-1);
    const parent = new Int32Array(grid.flags.length).fill(-1);
    steps[start] = 0;
    const order = [start];
    for (let q = 0; q < order.length; q++) {
      const i = order[q] ?? start;
      const p = grid.pos(i);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (steps[j] !== -1 || !passable[j] || !edgeOpen(this.world, j, -dx, -dz)) continue;
        steps[j] = (steps[i] ?? 0) + 1;
        parent[j] = i;
        order.push(j);
      }
    }
    const centre = (i: number): Point => {
      const p = grid.pos(i);
      return grid.tileCenter(p.x, p.z);
    };
    const back = (i: number): Point[] => {
      const out: Point[] = [];
      for (let k = i; k !== -1; k = parent[k] ?? -1) out.push(centre(k));
      return out;
    };
    return { steps, order, back };
  }
}

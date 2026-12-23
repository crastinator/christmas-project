import { DT } from '../core/loop';
import type { Rng } from '../core/rng';
import { GlobeShaker } from '../sim/shaker';
import type { Simulation } from '../sim/simulation';
import { GENERAL_EVENTS } from './general';

/** Cheer at which the Grinch shakes the globe: about three shakes per globe (PLAN §3.14). */
export const SHAKE_THRESHOLDS: readonly number[] = [36, 70, 100];
// Shake after two blocks in the lakes, while there's still a block to slide.
const LAKES_SHAKE_THRESHOLDS = [16, ...SHAKE_THRESHOLDS.slice(1)];
// The bridges: after two planks (one may slide off), then while beacons or the letter remain.
const BRIDGES_SHAKE_THRESHOLDS = [12, 56, 88];
// The cave, in cheer (lantern 10 + shard 12, each carry goal 5 a thing, 6 + 12 done): once the
// lantern burns, then, doing the goals one after the other, with two things on the first (table or
// spruce) and with two on the second, so an item or an ornament can be knocked off. Alternating
// between them can bring a shake when neither has anything left to lose; others are picked then.
const CAVE_SHAKE_THRESHOLDS = [22, 32, 65];
/** Seconds the Grinch's hands close in before the kick. */
export const SHAKE_WARN = 0.8;
/** Seconds the controls stay locked from the kick. */
export const SHAKE_LOCK = 0.6;
/** Seconds from the kick to the event. */
export const SHAKE_PEAK = 0.5;
/** Shortest shake, from the kick to settled. */
const SHAKE_MIN = 2.2;
/** How long the Grinch rocks the globe back and forth. */
const ROCK = 1.1;
const TICK = DT;

export interface ShakeEventDef {
  id: string;
  /** 0 = cannot happen now. */
  weight(sim: Simulation): number;
  apply(sim: Simulation, rng: Rng, dir: { x: number; z: number }): void;
}

type Phase = 'idle' | 'warn' | 'shaking';

/**
 * Turns cheer into shakes: hands close in, the globe tilts on a spring, the controls lock for a
 * moment and one shake event happens at the peak. Deterministic: stepped by the simulation tick,
 * choices from `rng.fork('shake')`.
 */
export class ShakeDirector {
  readonly shaker = new GlobeShaker();
  phase: Phase = 'idle';
  /** Shakes so far in this globe. */
  count = 0;
  /** 0..1: how present the Grinch is (hands, darker sky, wider camera). */
  grinch = 0;
  /** The last event that happened, for tests and the debug API. */
  lastEvent: string | null = null;
  private t = 0;
  private dir = 0;
  private fired = false;
  private forced: string | null = null;
  private readonly rng: Rng;
  private readonly thresholds: readonly number[];
  private readonly announced = new Set<string>();

  constructor(
    private readonly sim: Simulation,
    private readonly events: readonly ShakeEventDef[] = GENERAL_EVENTS,
  ) {
    this.rng = sim.rng.fork('shake');
    const theme = sim.world.theme;
    this.thresholds =
      theme === 'lakes'
        ? LAKES_SHAKE_THRESHOLDS
        : theme === 'bridges'
          ? BRIDGES_SHAKE_THRESHOLDS
          : theme === 'cave'
            ? CAVE_SHAKE_THRESHOLDS
            : SHAKE_THRESHOLDS;
  }

  /** Controls are ignored from the kick for SHAKE_LOCK seconds. */
  get locked(): boolean {
    return this.phase === 'shaking' && this.t < SHAKE_LOCK;
  }

  /** 0..1 towards the next shake, for the meter; 1 once all shakes are spent. */
  meter(): number {
    const cheer = this.sim.goals?.cheer ?? 0;
    const next = this.thresholds[this.count];
    if (next === undefined) return 1;
    const prev = this.thresholds[this.count - 1] ?? 0;
    return Math.max(0, Math.min(1, (cheer - prev) / (next - prev)));
  }

  /** Starts a shake now (debug, tests); `eventId` picks the event instead of the dice. */
  force(eventId: string | null = null): void {
    if (this.phase !== 'idle' || this.sim.stage) return;
    this.forced = eventId;
    this.begin();
  }

  update(): void {
    const goals = this.sim.goals;
    if (this.phase === 'idle') {
      const next = this.thresholds[this.count];
      // A scene or a puzzle is not interrupted: the shake comes right after it.
      if (!this.sim.stage && goals && !goals.complete && next !== undefined && goals.cheer >= next)
        this.begin();
    } else if (this.phase === 'warn') {
      this.t += TICK;
      this.grinch = Math.min(1, this.t / SHAKE_WARN);
      if (this.t >= SHAKE_WARN) this.kick();
    } else {
      this.t += TICK;
      if (!this.fired && this.t >= SHAKE_PEAK) this.peak();
      if (this.t >= SHAKE_MIN && this.shaker.settled) {
        this.phase = 'idle';
        this.sim.events.emit('shake:settled', {});
      }
      if (this.t > SHAKE_MIN - 0.6) this.grinch = Math.max(0, this.grinch - TICK / 0.6);
    }
    this.shaker.update(TICK);
  }

  private begin(): void {
    this.phase = 'warn';
    this.t = 0;
    this.count++;
    this.fired = false;
  }

  private kick(): void {
    this.phase = 'shaking';
    this.t = 0;
    this.dir = this.rng.range(0, Math.PI * 2);
    this.shaker.kick(1, this.dir, ROCK);
    this.sim.events.emit('shake:start', {
      strength: 1,
      dirX: Math.sin(this.dir),
      dirZ: Math.cos(this.dir),
    });
  }

  private peak(): void {
    this.fired = true;
    const event = this.pick();
    this.lastEvent = event?.id ?? null;
    event?.apply(this.sim, this.rng.fork(`event:${this.count}`), {
      x: Math.sin(this.dir),
      z: Math.cos(this.dir),
    });
    this.sim.events.emit('shake:peak', { event: event?.id ?? null, curse: this.nextCurse() });
  }

  private pick(): ShakeEventDef | null {
    if (this.forced !== null) {
      const id = this.forced;
      this.forced = null;
      return this.events.find((e) => e.id === id) ?? null;
    }
    const weighted = this.events.map((e) => ({ e, w: Math.max(0, e.weight(this.sim)) }));
    const total = weighted.reduce((s, x) => s + x.w, 0);
    // Always draw, so the sequence of draws only depends on the number of shakes.
    let roll = this.rng.next() * total;
    if (total <= 0) return null;
    for (const { e, w } of weighted) {
      roll -= w;
      if (roll < 0 && w > 0) return e;
    }
    return weighted.findLast((x) => x.w > 0)?.e ?? null;
  }

  /** The curse card shown at this shake: the next active disruption not yet shown. */
  private nextCurse(): string | null {
    const rules = this.sim.rules;
    const curses = rules
      .activeIds()
      .filter((id) => rules.all().find((d) => d.id === id)?.kind === 'disruption')
      .sort();
    const next = curses.find((id) => !this.announced.has(id)) ?? null;
    if (next) this.announced.add(next);
    return next;
  }
}

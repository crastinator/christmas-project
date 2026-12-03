import { DT } from '../core/loop';
import type { SimClock } from './clock';

/** Sim-time timers. Every call returns its cancel. */
export interface Scheduler {
  after(seconds: number, fn: () => void): () => void;
  every(seconds: number, fn: () => void): () => void;
}

interface Timer {
  id: number;
  due: number;
  /** Ticks between runs; 0 for a one-shot timer. */
  interval: number;
  fn: () => void;
}

/** Whole ticks, at least one, so a timer never fires in the tick that created it. */
export function secondsToTicks(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error(`Bad timer delay: ${seconds}`);
  return Math.max(1, Math.round(seconds / DT));
}

/** Runs due timers once per tick, ordered by due tick, then creation order. */
export class TickScheduler implements Scheduler {
  private timers: Timer[] = [];
  private counter = 0;

  constructor(private readonly clock: SimClock) {}

  after(seconds: number, fn: () => void): () => void {
    return this.add(secondsToTicks(seconds), 0, fn);
  }

  every(seconds: number, fn: () => void): () => void {
    const ticks = secondsToTicks(seconds);
    return this.add(ticks, ticks, fn);
  }

  run(): void {
    const now = this.clock.tick;
    const due = this.timers
      .filter((t) => t.due <= now)
      .sort((a, b) => a.due - b.due || a.id - b.id);
    for (const t of due) {
      if (!this.timers.includes(t)) continue;
      if (t.interval > 0) t.due += t.interval;
      else this.cancel(t);
      t.fn();
    }
  }

  count(): number {
    return this.timers.length;
  }

  private add(delay: number, interval: number, fn: () => void): () => void {
    const t: Timer = { id: this.counter++, due: this.clock.tick + delay, interval, fn };
    this.timers.push(t);
    return () => {
      this.cancel(t);
    };
  }

  private cancel(t: Timer): void {
    const i = this.timers.indexOf(t);
    if (i >= 0) this.timers.splice(i, 1);
  }
}

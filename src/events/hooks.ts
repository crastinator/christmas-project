import type { Hooks } from './bus';

export type HookKey = keyof Hooks;
export type HookFn<K extends HookKey> = (e: Hooks[K]) => void;

interface Tap {
  priority: number;
  order: number;
  fn: (e: never) => void;
}

/** Ordered by priority (lower first), then by tap order. */
export class HookBus {
  private readonly taps = new Map<HookKey, Tap[]>();
  private counter = 0;

  tap<K extends HookKey>(key: K, priority: number, fn: HookFn<K>): () => void {
    const list = this.taps.get(key) ?? [];
    const entry: Tap = { priority, order: this.counter++, fn };
    list.push(entry);
    list.sort((a, b) => a.priority - b.priority || a.order - b.order);
    this.taps.set(key, list);
    return () => {
      const i = list.indexOf(entry);
      if (i >= 0) list.splice(i, 1);
    };
  }

  run<K extends HookKey>(key: K, e: Hooks[K]): Hooks[K] {
    const list = this.taps.get(key) ?? [];
    // A tap may untap another (e.g. by switching its rule off); that one must not run any more.
    for (const t of [...list]) if (list.includes(t)) (t.fn as HookFn<K>)(e);
    return e;
  }

  tapCount(): number {
    let n = 0;
    for (const list of this.taps.values()) n += list.length;
    return n;
  }
}

import mitt from 'mitt';

export type RespawnReason = 'manual' | 'fell' | 'stuck' | 'hazard';

/** Every simulation event. Add new ones here with a typed payload (PLAN §3.5). */
export type Events = {
  'rule:activated': { ruleId: string };
  'rule:deactivated': { ruleId: string };
  'zone:enter': { zoneId: string; entityId: number; tags: readonly string[] };
  'zone:exit': { zoneId: string; entityId: number; tags: readonly string[] };
  'player:respawn': { reason: RespawnReason; x: number; z: number };
};

/** Synchronous hooks that rules may use to change an action before it happens. */
export type Hooks = {
  'respawn:before': {
    readonly reason: RespawnReason;
    x: number;
    z: number;
  };
};

export type EventKey = keyof Events;
export type EventHandler<K extends EventKey> = (e: Events[K]) => void;

type Queued = { [K in EventKey]: { key: K; payload: Events[K] } }[EventKey];

/**
 * Events emitted during a tick are queued and delivered at its end, in emit order, so handlers
 * never run in the middle of a system. Events emitted by handlers wait for the next flush.
 */
export class EventBus {
  private readonly emitter = mitt<Events>();
  private queue: Queued[] = [];
  private listeners = 0;

  on<K extends EventKey>(key: K, fn: EventHandler<K>): () => void {
    let on = true;
    // mitt calls a copy of the handler list, so a listener removed mid-dispatch must check itself.
    const handler: EventHandler<K> = (e) => {
      if (on) fn(e);
    };
    this.emitter.on(key, handler);
    this.listeners++;
    return () => {
      if (!on) return;
      on = false;
      this.emitter.off(key, handler);
      this.listeners--;
    };
  }

  emit<K extends EventKey>(key: K, payload: Events[K]): void {
    this.queue.push({ key, payload } as Queued);
  }

  flush(): void {
    const batch = this.queue;
    this.queue = [];
    for (let i = 0; i < batch.length; i++) {
      const q = batch[i];
      if (!q) continue;
      try {
        this.emitter.emit(q.key, q.payload as never);
      } catch (err) {
        // The rest of the batch is delivered on the next flush, ahead of newer events.
        this.queue = [...batch.slice(i + 1), ...this.queue];
        throw err;
      }
    }
  }

  get pending(): number {
    return this.queue.length;
  }

  listenerCount(): number {
    return this.listeners;
  }
}

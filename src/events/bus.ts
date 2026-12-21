import mitt from 'mitt';

export type RespawnReason = 'manual' | 'fell' | 'stuck' | 'hazard' | 'fainted';

/** A present's colour: the roof (and bow) of the house it belongs to. */
export type PresentColor = 'red' | 'blue' | 'green';

/** Every simulation event. Add new ones here with a typed payload (PLAN §3.5). */
export type Events = {
  'rule:activated': { ruleId: string };
  'rule:deactivated': { ruleId: string };
  'zone:enter': { zoneId: string; entityId: number; tags: readonly string[] };
  'zone:exit': { zoneId: string; entityId: number; tags: readonly string[] };
  'player:respawn': { reason: RespawnReason; x: number; z: number };
  /** The elf stepped into a hole at (x, z) from ground at height y; he respawns after FALL_TIME. */
  'player:fall': { x: number; z: number; y: number };
  /** The elf took a hit at (x, z); `hearts` left (0: he faints). */
  'player:hurt': { hearts: number; x: number; z: number };
  /** Out of hearts at (x, z): he drops what he carries and wakes at the start. */
  'player:faint': { x: number; z: number };
  /** The elf jumps from (fromX, fromZ) over an obstacle to (x, z) (Simulation.hopTo). */
  'player:hop': { fromX: number; fromZ: number; x: number; z: number };
  /** A shake knocks the elf over: he slides along (dirX, dirZ) and lies stunned for `time` s. */
  'player:tumble': { dirX: number; dirZ: number; time: number };
  /** The elf ran into an obstacle at (x, z) with `speed` m/s towards it. */
  'player:bump': { x: number; z: number; speed: number };
  'interact:done': { id: string };
  /** Fragile ice (src/sim/fragile.ts) on tile `tile` centred at (x, z): cracked, broke, froze over. */
  'fragile:crack': { tile: number; x: number; z: number };
  'fragile:break': { tile: number; x: number; z: number };
  'fragile:regrow': { tile: number; x: number; z: number };
  'lamp:lit': { index: number; lit: number; total: number };
  'goal:unlocked': { goal: string };
  'goal:progress': { goal: string; n: number; total: number };
  'goal:solved': { goal: string };
  /** A shard appears: it flies from (fromX, fromY, fromZ) and lands at (x, z). */
  'shard:spawned': {
    goal: string;
    x: number;
    z: number;
    fromX: number;
    fromY: number;
    fromZ: number;
  };
  'shard:collected': { goal: string; count: number; total: number };
  'present:pickup': { index: number; color: PresentColor };
  'present:delivered': { index: number; house: number };
  'present:rejected': { index: number; house: number; color: PresentColor };
  'present:dropped': { index: number; x: number; z: number };
  'present:moved': { index: number; x: number; z: number };
  'bell:rung': { post: number; size: number; correct: boolean; step: number };
  'bells:swapped': { a: number; b: number };
  'stone:read': { order: readonly number[] };
  /** A slow hit: the ice block only cracks. */
  'block:cracked': { index: number; speed: number };
  'block:broken': { index: number; color: PresentColor; n: number; total: number };
  'block:moved': { index: number; x: number; z: number };
  /** The elf touched the next point of the star; `lines` drawn so far of `total`. */
  'star:point': { touched: number; lines: number; total: number };
  'star:melted': { lines: number; total: number };
  'letter:blown': { x: number; z: number };
  'letter:caught': { x: number; z: number };
  /** Globe 3: wooden planks for the broken bridge (`gap` is a tile index). */
  'plank:pickup': { index: number };
  'plank:laid': { index: number; gap: number; n: number; total: number };
  /** The elf fell with it: the plank is back on the camp. */
  'plank:lost': { index: number };
  /** A shake slid the last plank laid off the bridge: back on the camp. */
  'plank:slid': { index: number; gap: number };
  'beacon:lit': { index: number; lit: number; total: number };
  /** The letter on the far pillar was taken. */
  'letter:taken': { x: number; z: number };
  /** Globe 4: the ember from the old campfire, carried up to the big lantern. */
  'ember:taken': Record<string, never>;
  /** It went out (a fall into the abyss, a shake): a new one glows at the campfire. */
  'ember:lost': { reason: 'fell' | 'shake' | 'faint' };
  'torch:lit': { index: number; x: number; z: number };
  /** The big lantern burns: the icicle curtain over the cave mouth melts. */
  'lantern:lit': { x: number; z: number };
  /** Kūčių items carried to the table and straw ornaments hung on the spruce. */
  'item:pickup': { index: number };
  'item:placed': { index: number; n: number; total: number };
  'item:lost': { index: number };
  /** A shake slid an item off the table onto a lower terrace. */
  'item:slid': { index: number; x: number; z: number };
  'straw:pickup': { index: number };
  'straw:placed': { index: number; n: number; total: number };
  'straw:lost': { index: number };
  /** A shake knocked an ornament off the spruce onto the cave floor. */
  'straw:fell': { index: number; x: number; z: number };
  /** A shake slid a snow slab off a ledge onto (x, z); it melts away after `time` s. */
  'slab:fell': { x: number; z: number; r: number; time: number };
  'slab:cleared': { x: number; z: number };
  /** Trukdis #5: a key part picked up (`n` held of `total`) and the gate unlocked at (x, z). */
  'key:part': { index: number; n: number; total: number };
  'gate:unlocked': { x: number; z: number };
  /** Trukdis #11: a spruce starts to freeze, fires its needles, its ice falls off; the elf is hit. */
  'ice:freeze': { x: number; z: number };
  'ice:volley': { x: number; z: number };
  'ice:thaw': { x: number; z: number };
  'ice:hit': { x: number; z: number };
  /** Trukdis #15: the elf came upon the glade; the show lit a spruce; he touched one. */
  'glade:found': Record<string, never>;
  'glade:lit': { tree: number };
  'glade:touched': { tree: number; right: boolean };
  /** A round repeated right (`n` done), and the way to the lone house open. */
  'glade:round': { n: number };
  'glade:open': Record<string, never>;
  cheer: { amount: number; total: number };
  'globe:complete': Record<string, never>;
  'shake:start': { strength: number; dirX: number; dirZ: number };
  'shake:peak': { event: string | null; curse: string | null };
  'shake:settled': Record<string, never>;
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

import { DT } from '../core/loop';
import { createRng, hash32, type Rng } from '../core/rng';
import { EventBus, type RespawnReason } from '../events/bus';
import { HookBus } from '../events/hooks';
import { IDLE, InputTransforms, type InputFrame } from '../input/actions';
import { RuleManager } from '../rules/manager';
import type { RuleDef, TickPhase, ViewHost } from '../rules/rule';
import { Stats } from '../stats/stats';
import { createFlatWorld, type WorldData } from '../world/flatWorld';
import { ZoneSystem } from '../zones/zones';
import { MutableClock } from './clock';
import { TickScheduler } from './scheduler';

export const PLAYER_ID = 1;
export const PLAYER_RADIUS = 0.35;
/** The elf stays this far inside the globe's tile radius. */
export const EDGE_MARGIN = 0.5;
/** Knockback velocity kept per tick; a push of v m/s carries the elf about v × 0.11 m. */
export const KNOCKBACK_DAMPING = 0.85;
const KNOCKBACK_STOP = 0.05;

export { IDLE, type InputFrame };

export interface PlayerState {
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  facing: number;
  /** Distance moved in the last tick divided by DT. */
  speed: number;
  /** Knockback velocity (m/s), independent of walking speed; decays every tick. */
  pushX: number;
  pushZ: number;
}

export interface SimOptions {
  seed: number;
  globeIndex?: number;
  rules?: readonly RuleDef[];
  /** Rule ids to activate; defaults to every curse unlocked for this globe. */
  activeRules?: readonly string[];
  view?: ViewHost;
}

/** Headless, deterministic game state. No DOM, no renderer. */
export class Simulation {
  readonly clock = new MutableClock();
  readonly rng: Rng;
  readonly world: WorldData;
  readonly stats = new Stats();
  readonly zones: ZoneSystem;
  readonly player: PlayerState;
  readonly rules: RuleManager;
  readonly globeIndex: number;
  readonly seed: number;
  readonly scheduler = new TickScheduler(this.clock);
  readonly events = new EventBus();
  readonly inputTransforms = new InputTransforms();
  /** This tick's input after every transform; rules read actions from it. */
  input: InputFrame = IDLE;
  readonly hooks = new HookBus();
  private readonly playerZones = new Map<string, readonly string[]>();
  private readonly tickFns: Record<TickPhase, Set<() => void>> = {
    pre: new Set(),
    post: new Set(),
  };

  constructor(opts: SimOptions) {
    this.globeIndex = opts.globeIndex ?? 1;
    this.seed = opts.seed;
    this.rng = createRng(hash32(opts.seed, this.globeIndex));
    this.world = createFlatWorld(opts.seed);
    this.zones = new ZoneSystem(this.world.grid);
    const { x, z } = this.world.spawn;
    this.player = { x, z, prevX: x, prevZ: z, facing: 0, speed: 0, pushX: 0, pushZ: 0 };
    this.rules = new RuleManager(this, opts.rules ?? [], opts.view);
    for (const id of opts.activeRules ?? this.rules.unlockedFor(this.globeIndex)) {
      this.rules.activate(id);
    }
  }

  onTick(fn: () => void, phase: TickPhase): () => void {
    const set = this.tickFns[phase];
    set.add(fn);
    return () => set.delete(fn);
  }

  tickHookCount(): number {
    return this.tickFns.pre.size + this.tickFns.post.size;
  }

  tick(input: InputFrame): void {
    this.scheduler.run();
    this.input = this.inputTransforms.apply(input, this.clock);
    this.runTick('pre');
    this.move(this.input);
    this.trackZones();
    this.runTick('post');
    this.clock.tick++;
    this.events.flush();
  }

  advance(n: number, input: InputFrame = IDLE): void {
    for (let i = 0; i < n; i++) this.tick(input);
  }

  teleport(x: number, z: number): void {
    const p = this.player;
    p.x = p.prevX = x;
    p.z = p.prevZ = z;
    p.speed = 0;
    p.pushX = p.pushZ = 0;
  }

  /** Adds a knockback velocity (m/s). It moves the elf even while walking speed is 0 (stun). */
  knockback(vx: number, vz: number): void {
    if (!Number.isFinite(vx) || !Number.isFinite(vz)) return;
    this.player.pushX += vx;
    this.player.pushZ += vz;
  }

  /** Puts the elf back at the spawn point; rules may move the target via 'respawn:before'. */
  respawn(reason: RespawnReason): void {
    const { x, z } = this.world.spawn;
    const target = this.hooks.run('respawn:before', { reason, x, z });
    this.teleport(target.x, target.z);
    this.events.emit('player:respawn', { reason, x: target.x, z: target.z });
  }

  stateHash(): number {
    const p = this.player;
    return hash32(this.clock.tick, p.x, p.z, p.facing, p.pushX, p.pushZ, this.zones.version);
  }

  private move(input: InputFrame): void {
    const p = this.player;
    p.prevX = p.x;
    p.prevZ = p.z;
    this.applyKnockback();
    let dx = input.moveX;
    let dz = input.moveZ;
    const len = Math.hypot(dx, dz);
    if (len > 1) {
      dx /= len;
      dz /= len;
    }
    if (len === 0) {
      p.speed = Math.hypot(p.x - p.prevX, p.z - p.prevZ) / DT;
      return;
    }
    const speed = this.stats.get('player.moveSpeed', PLAYER_ID);
    p.x += dx * speed * DT;
    p.z += dz * speed * DT;
    p.facing = Math.atan2(dx, dz);
    this.resolveCollisions();
    p.speed = Math.hypot(p.x - p.prevX, p.z - p.prevZ) / DT;
  }

  private applyKnockback(): void {
    const p = this.player;
    if (p.pushX === 0 && p.pushZ === 0) return;
    p.x += p.pushX * DT;
    p.z += p.pushZ * DT;
    this.resolveCollisions();
    p.pushX *= KNOCKBACK_DAMPING;
    p.pushZ *= KNOCKBACK_DAMPING;
    if (Math.hypot(p.pushX, p.pushZ) < KNOCKBACK_STOP) p.pushX = p.pushZ = 0;
  }

  /** A hook removed by an earlier one this tick (e.g. its rule was switched off) is skipped. */
  private runTick(phase: TickPhase): void {
    const set = this.tickFns[phase];
    for (const fn of [...set]) if (set.has(fn)) fn();
  }

  private trackZones(): void {
    const p = this.player;
    const now = new Map(this.zones.at(p.x, p.z).map((z) => [z.id, z.tags] as const));
    for (const [zoneId, tags] of this.playerZones) {
      if (!now.has(zoneId)) {
        this.playerZones.delete(zoneId);
        this.events.emit('zone:exit', { zoneId, entityId: PLAYER_ID, tags });
      }
    }
    for (const [zoneId, tags] of now) {
      if (!this.playerZones.has(zoneId)) {
        this.playerZones.set(zoneId, tags);
        this.events.emit('zone:enter', { zoneId, entityId: PLAYER_ID, tags });
      }
    }
  }

  private resolveCollisions(): void {
    const p = this.player;
    for (const o of this.world.obstacles) {
      const dx = p.x - o.x;
      const dz = p.z - o.z;
      const min = o.r + PLAYER_RADIUS;
      const d = Math.hypot(dx, dz);
      if (d < min && d > 1e-6) {
        p.x = o.x + (dx / d) * min;
        p.z = o.z + (dz / d) * min;
      }
    }
    const limit = this.world.grid.radius - EDGE_MARGIN;
    const r = Math.hypot(p.x, p.z);
    if (r > limit) {
      p.x *= limit / r;
      p.z *= limit / r;
    }
  }
}

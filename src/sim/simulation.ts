import { DT } from '../core/loop';
import { createRng, hash32, type Rng } from '../core/rng';
import { EventBus, type RespawnReason } from '../events/bus';
import { HookBus } from '../events/hooks';
import { ShakeDirector } from '../events/shake';
import { GLOBE1_GOALS } from '../goals/globe1';
import { GLOBE2_GOALS } from '../goals/globe2';
import { GLOBE3_GOALS } from '../goals/globe3';
import { GLOBE4_GOALS } from '../goals/globe4';
import { GoalSystem } from '../goals/goals';
import type { GoalDef } from '../goals/types';
import { IDLE, InputTransforms, wasPressed, type InputFrame } from '../input/actions';
import { RuleManager } from '../rules/manager';
import type { RuleDef, TickPhase, ViewHost } from '../rules/rule';
import { Stats } from '../stats/stats';
import { generateFor, themeForGlobe } from '../world/themes';
import { TileFlag } from '../world/grid';
import { heightAt, isChasm, openFrom } from '../world/height';
import type { Obstacle, Point, WorldData } from '../world/types';
import { ZoneSystem } from '../zones/zones';
import { MutableClock } from './clock';
import { FragileIce } from './fragile';
import { Interactions, type Interactable } from './interact';
import type { OpenPrompt } from './prompt';
import type { Stage, StageMode } from './stage';
import { TickScheduler } from './scheduler';

export const PLAYER_ID = 1;
export const PLAYER_RADIUS = 0.35;
/** Hearts a globe starts with; losing the last sends the elf back to the start with all of them. */
export const MAX_HEARTS = 3;
/** Ticks after a hit in which another one is not counted, so one blow never costs two hearts. */
export const HURT_GRACE = 60;
/** The elf stays this far inside the globe's tile radius. */
export const EDGE_MARGIN = 0.5;
/** Knockback velocity kept per tick; a push of v m/s carries the elf about v × 0.11 m. */
const KNOCKBACK_DAMPING = 0.85;
/** On slippery ice a push dies out slower: a tumble carries the elf about twice as far. */
const ICE_KNOCKBACK_DAMPING = 0.93;
const KNOCKBACK_STOP = 0.05;
/** A small separation ends an existing contact, but does not start one. */
const TOUCH_GAP = 0.02;
const CONTACT_EPSILON = 1e-6;
const COLLISION_PASSES = 4;
/** Seconds from stepping into the abyss to being back on solid ground (src/world/height.ts). */
export const FALL_TIME = 1.2;
const FALL_TICKS = Math.round(FALL_TIME / DT);
/** m/s² of the drawn fall (the abyss is deep: he is out of sight long before the respawn). */
const FALL_GRAVITY = 22;
/** The respawn spot after a fall keeps this many tiles of solid ground on every side. */
const SAFE_RING = 1;
/** Seconds and peak height (metres) of a hop over an obstacle. */
export const HOP_TIME = 0.5;
export const HOP_HEIGHT = 0.7;
const HOP_TICKS = Math.round(HOP_TIME / DT);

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
  /** Own velocity (m/s) from the last tick; on slippery ice it carries over to the next. */
  vx: number;
  vz: number;
  /** Height of the ground under him (globe 3's terraces; 0 elsewhere), or of his fall. */
  y: number;
  prevY: number;
}

/** The elf stepped into the abyss: he drops for FALL_TIME, then is put back on solid ground. */
export interface FallState {
  /** Tick the fall began on. */
  tick: number;
  /** Ground height he fell from. */
  fromY: number;
}

/** A scripted jump: the elf flies from (fromX, fromZ) to (toX, toZ) over whatever is between. */
export interface HopState {
  tick: number;
  fromX: number;
  fromZ: number;
  fromY: number;
  toX: number;
  toZ: number;
  toY: number;
}

export interface SimOptions {
  seed: number;
  globeIndex?: number;
  rules?: readonly RuleDef[];
  /** Rule ids to activate; defaults to the eligible curses within this globe's limit. */
  activeRules?: readonly string[];
  view?: ViewHost;
  /** A prebuilt world (tests); defaults to the generator for this seed. */
  world?: WorldData;
  /** Goals of the globe; defaults to the first globe's when the world has goal sites. */
  goals?: readonly GoalDef[];
}

function defaultGoals(world: WorldData): readonly GoalDef[] {
  if (world.lakes) return GLOBE2_GOALS;
  if (world.bridges) return GLOBE3_GOALS;
  if (world.cave) return GLOBE4_GOALS;
  return GLOBE1_GOALS;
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
  private stunTicks = 0;
  /** Obstacles the elf touched last tick, so a bump is reported once, not every tick. */
  private touching = new Set<Obstacle>();
  private readonly playerZones = new Map<string, readonly string[]>();
  readonly interactions = new Interactions();
  readonly goals: GoalSystem | null;
  readonly shake: ShakeDirector;
  /** Fragile ice: cracks, breaks and freezes over again (any globe; tiles or 'fragile' zones). */
  readonly fragile: FragileIce;
  /** What the interact action would use right now; the prompt and the touch button show it. */
  focus: Interactable | null = null;
  /** Set while the elf falls into the abyss. */
  fall: FallState | null = null;
  /** Set while the elf hops over an obstacle. */
  hop: HopState | null = null;
  hearts = MAX_HEARTS;
  private hurtAt = -Infinity;
  private readonly holding = new Set<() => boolean>();
  /** A question waiting for the player's answer; the world stands still meanwhile. */
  prompt: OpenPrompt | null = null;
  /** The rule that has the stage (src/sim/stage.ts), or null in ordinary play. */
  stage: Stage | null = null;
  /** Where a fall puts the elf back: the last spot with solid ground all around he stood on. */
  lastSafe: Point;
  /** Tiles the elf has stood on in this run (a shake only collapses bridges he has not crossed). */
  readonly visited = new Set<number>();
  /** Tile the elf stood on when this tick's move began (height-aware collision). */
  private home = -1;
  private readonly tickFns: Record<TickPhase, Set<() => void>> = {
    pre: new Set(),
    post: new Set(),
  };

  constructor(opts: SimOptions) {
    this.globeIndex = opts.globeIndex ?? 1;
    this.seed = opts.seed;
    this.rng = createRng(hash32(opts.seed, this.globeIndex));
    this.world = opts.world ?? generateFor(themeForGlobe(this.globeIndex), opts.seed);
    this.zones = new ZoneSystem(this.world.grid);
    this.fragile = new FragileIce(this);
    const { x, z } = this.world.spawn;
    this.player = {
      x,
      z,
      prevX: x,
      prevZ: z,
      facing: 0,
      speed: 0,
      pushX: 0,
      pushZ: 0,
      vx: 0,
      vz: 0,
      y: 0,
      prevY: 0,
    };
    this.player.y = this.player.prevY = heightAt(this.world, x, z);
    this.lastSafe = { x, z };
    const { sites, lakes, bridges, cave } = this.world;
    this.goals =
      sites || lakes || bridges || cave
        ? new GoalSystem(
            {
              world: this.world,
              sites,
              lakes,
              bridges,
              cave,
              rng: this.rng.fork('goals'),
              events: this.events,
              interactions: this.interactions,
              player: this.player,
              tick: () => this.clock.tick,
              handsFull: () => this.handsFull,
            },
            opts.goals ?? defaultGoals(this.world),
          )
        : null;
    this.shake = new ShakeDirector(this);
    this.rules = new RuleManager(this, opts.rules ?? [], opts.view);
    for (const id of opts.activeRules ?? this.rules.defaultActiveFor(this.globeIndex)) {
      this.rules.activate(id);
    }
  }

  /** Turns every rule off, so nothing it registered in the view outlives this run. */
  dispose(): void {
    for (const id of this.rules.activeIds()) this.rules.deactivate(id);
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
    if (this.prompt) return;
    this.scheduler.run();
    this.input = this.inputTransforms.apply(input, this.clock);
    this.runTick('pre');
    // The Grinch has the globe: for a moment the elf only tumbles.
    const locked = this.controlsLocked;
    if (this.stunTicks > 0) this.stunTicks--;
    if (this.fall) this.falling();
    else if (this.hop) this.hopping();
    else this.move(locked ? IDLE : this.input);
    const underfoot = this.world.grid.worldToIndex(this.player.x, this.player.z);
    this.fragile.update(this.airborne ? -1 : underfoot);
    if (!this.airborne && this.fragile.isBroken(underfoot)) this.checkGround();
    this.focus = this.airborne || this.stageLocked ? null : this.nearbyAction();
    if (wasPressed(this.input, 'interact') && !locked && this.focus) {
      const used = this.focus;
      used.act();
      this.events.emit('interact:done', { id: used.id });
      this.focus = this.stageLocked ? null : this.nearbyAction();
    }
    this.goals?.update();
    this.shake.update();
    this.trackZones();
    this.runTick('post');
    this.clock.tick++;
    this.events.flush();
  }

  private nearbyAction(): Interactable | null {
    // A question opened by an action hides every action until it is answered.
    if (this.prompt) return null;
    const { x, y, z } = this.player;
    const own = this.stage && `${this.stage.owner}/`;
    return this.interactions.nearest(
      x,
      z,
      (item) =>
        (!own || item.id.startsWith(own)) &&
        // Objects a full terrace above or below the elf cannot be reached across a cliff.
        (!this.world.heights || Math.abs(heightAt(this.world, item.x, item.z) - y) < 0.6),
    );
  }

  /** The elf ignores the controls this tick: a shake, a stun, the air, or a scene. */
  private get controlsLocked(): boolean {
    return this.shake.locked || this.stunned || this.airborne || this.stageLocked;
  }

  /** The elf cannot walk now: the controls are locked, or a rule holds him to the spot. */
  get held(): boolean {
    return this.controlsLocked || this.stats.get('player.moveSpeed', PLAYER_ID) <= 0;
  }

  private get stageLocked(): boolean {
    return this.stage !== null && this.stage.mode !== 'play';
  }

  /**
   * Gives the stage to `owner`, or changes its mode if he has it. Refused (false) while another
   * rule has it and in a moment that must play out first: a shake, a question, a fall, or an elf
   * who cannot move (freezing the rule that holds him would hold him for good).
   */
  takeStage(owner: string, mode: StageMode): boolean {
    if (this.stage?.owner === owner) {
      this.stage.mode = mode;
      return true;
    }
    if (this.stage || this.prompt || this.shake.phase !== 'idle') return false;
    if (this.held) return false;
    this.stage = { owner, mode };
    return true;
  }

  leaveStage(owner: string): void {
    if (this.stage?.owner === owner) this.stage = null;
  }

  /** Whether another rule has the stage, so `ruleId` waits. */
  frozen(ruleId: string): boolean {
    return this.stage !== null && this.stage.owner !== ruleId;
  }

  advance(n: number, input: InputFrame = IDLE): void {
    for (let i = 0; i < n; i++) this.tick(input);
  }

  teleport(x: number, z: number): void {
    const p = this.player;
    p.x = p.prevX = x;
    p.z = p.prevZ = z;
    p.y = p.prevY = heightAt(this.world, x, z);
    p.speed = 0;
    p.pushX = p.pushZ = 0;
    p.vx = p.vz = 0;
    this.touching.clear();
    this.fragile.leave();
    this.stunTicks = 0;
    this.fall = null;
    this.hop = null;
    this.home = -1;
  }

  /** Whether the elf carries something: a goal's thing or a rule's. */
  get handsFull(): boolean {
    if (this.goals?.carrying()) return true;
    for (const holds of this.holding) if (holds()) return true;
    return false;
  }

  /** While `fn` returns true a rule's thing is in the elf's hands. */
  holdHands(fn: () => boolean): () => void {
    this.holding.add(fn);
    return () => this.holding.delete(fn);
  }

  /** Puts a question to the player (one at a time); the world waits for answer(). */
  ask(prompt: OpenPrompt): boolean {
    if (this.prompt) return false;
    this.prompt = prompt;
    // The last tick's speed would keep him marching on the spot.
    this.player.speed = 0;
    return true;
  }

  /** The player's choice for the open question; false if there is none or the index is wrong. */
  answer(index: number): boolean {
    const p = this.prompt;
    if (!p || !Number.isInteger(index) || index < 0 || index >= p.answers.length) return false;
    this.prompt = null;
    p.onAnswer(index);
    return true;
  }

  /**
   * Jumps to (x, z) over anything in between, in HOP_TIME with the controls locked. The caller
   * picks a landing spot the elf may stand on; a hole there still starts a fall. Refused (false)
   * while he falls, hops, is pushed or cannot move.
   */
  hopTo(x: number, z: number): boolean {
    const p = this.player;
    if (this.held || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (p.pushX !== 0 || p.pushZ !== 0) return false;
    p.vx = p.vz = 0;
    p.facing = Math.atan2(x - p.x, z - p.z);
    this.hop = {
      tick: this.clock.tick,
      fromX: p.x,
      fromZ: p.z,
      fromY: p.y,
      toX: x,
      toZ: z,
      toY: heightAt(this.world, x, z),
    };
    this.events.emit('player:hop', { fromX: p.x, fromZ: p.z, x, z });
    return true;
  }

  /** Whether the tile is a hole the elf falls into: the abyss (globe 3) or broken fragile ice. */
  isHole(idx: number): boolean {
    return isChasm(this.world, idx) || this.fragile.isBroken(idx);
  }

  /** Whether the elf slides at (x, z): slippery ice tiles or a zone tagged 'ice'. */
  onIce(x: number, z: number): boolean {
    const i = this.world.grid.worldToIndex(x, z);
    return (i >= 0 && this.world.grid.has(i, TileFlag.Slippery)) || this.zones.any(x, z, 'ice');
  }

  /** The elf ignores the controls for `seconds` (he is lying in the snow). */
  stun(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    this.stunTicks = Math.max(this.stunTicks, Math.round(seconds / DT));
  }

  /** Falling into the abyss or hopping: off the ground, so nothing underfoot or in reach counts. */
  get airborne(): boolean {
    return this.fall !== null || this.hop !== null;
  }

  get stunned(): boolean {
    return this.stunTicks > 0;
  }

  /**
   * Adds a knockback velocity (m/s). It moves the elf even while walking speed is 0 (stun), but
   * not in the air, where it would only throw him sideways after he lands.
   */
  knockback(vx: number, vz: number): void {
    if (!Number.isFinite(vx) || !Number.isFinite(vz) || this.airborne) return;
    this.player.pushX += vx;
    this.player.pushZ += vz;
  }

  /**
   * A hit costs the elf a heart, except in the air and within HURT_GRACE of the last one. On the
   * last heart he faints: 'player:faint' listeners drop what he carries, he wakes at the start,
   * hearts full.
   */
  hurt(): boolean {
    const tick = this.clock.tick;
    if (this.airborne || tick - this.hurtAt < HURT_GRACE) return false;
    this.hurtAt = tick;
    this.hearts--;
    const { x, z } = this.player;
    this.events.emit('player:hurt', { hearts: this.hearts, x, z });
    if (this.hearts > 0) return true;
    this.events.emit('player:faint', { x, z });
    this.respawn('fainted');
    this.hearts = MAX_HEARTS;
    return true;
  }

  /**
   * Puts the elf back at the spawn point, or after a fall on the last safe spot he stood on;
   * rules may move the target via 'respawn:before'. A question still open is withdrawn.
   */
  respawn(reason: RespawnReason): void {
    this.prompt = null;
    const { x, z } = reason === 'fell' ? this.lastSafe : this.world.spawn;
    const target = this.hooks.run('respawn:before', { reason, x, z });
    this.teleport(target.x, target.z);
    const p = this.player;
    if (reason === 'fell' && this.insideObstacle()) {
      // Something rose there since: he lands beside it, not a tick later thrown out of it.
      if (this.world.heights) this.home = this.world.grid.worldToIndex(p.x, p.z);
      this.resolveCollisions();
      this.teleport(p.x, p.z);
    }
    this.events.emit('player:respawn', { reason, x: p.x, z: p.z });
  }

  stateHash(): number {
    const p = this.player;
    const base = [this.clock.tick, p.x, p.z, p.facing, p.pushX, p.pushZ, this.zones.version];
    // The flat globes keep their old hashes: height only counts where there is any.
    return this.world.heights ? hash32(...base, p.y, this.fall?.tick ?? -1) : hash32(...base);
  }

  /** One tick of a fall; at its end the elf is back on solid ground. */
  private falling(): void {
    const p = this.player;
    const f = this.fall;
    if (!f) return;
    p.prevX = p.x;
    p.prevZ = p.z;
    p.prevY = p.y;
    p.speed = 0;
    const k = this.clock.tick - f.tick;
    const t = k * DT;
    p.y = f.fromY - 0.5 * FALL_GRAVITY * t * t;
    if (k >= FALL_TICKS) this.respawn('fell');
  }

  /** One tick of a hop: a straight line on the ground, a parabola in height. */
  private hopping(): void {
    const p = this.player;
    const h = this.hop;
    if (!h) return;
    p.prevX = p.x;
    p.prevZ = p.z;
    p.prevY = p.y;
    const k = Math.min(1, (this.clock.tick - h.tick + 1) / HOP_TICKS);
    p.x = h.fromX + (h.toX - h.fromX) * k;
    p.z = h.fromZ + (h.toZ - h.fromZ) * k;
    p.y = h.fromY + (h.toY - h.fromY) * k + 4 * HOP_HEIGHT * k * (1 - k);
    p.speed = Math.hypot(p.x - p.prevX, p.z - p.prevZ) / DT;
    if (k < 1) return;
    this.hop = null;
    this.touching.clear();
    this.home = -1;
    this.checkGround();
  }

  /** After a move: a hole underfoot starts a fall; solid ground all around is the new safe spot. */
  private checkGround(): void {
    const p = this.player;
    const grid = this.world.grid;
    const i = grid.worldToIndex(p.x, p.z);
    if (i >= 0 && this.isHole(i)) {
      this.fall = { tick: this.clock.tick, fromY: p.prevY };
      p.y = p.prevY;
      p.pushX = p.pushZ = 0;
      p.vx = p.vz = 0;
      this.stunTicks = 0;
      this.events.emit('player:fall', { x: p.x, z: p.z, y: p.y });
      return;
    }
    p.y = heightAt(this.world, p.x, p.z);
    if (i >= 0) this.visited.add(i);
    if (i >= 0 && this.solidAround(i)) {
      this.lastSafe.x = p.x;
      this.lastSafe.z = p.z;
    }
  }

  /** Whether the tile and every tile around it is ground that cannot give way. */
  private solidAround(idx: number): boolean {
    const grid = this.world.grid;
    const t = grid.pos(idx);
    for (let dz = -SAFE_RING; dz <= SAFE_RING; dz++) {
      for (let dx = -SAFE_RING; dx <= SAFE_RING; dx++) {
        const x = t.x + dx;
        const z = t.z + dz;
        if (!grid.inGlobe(x, z)) continue;
        if (!this.solidTile(grid.idx(x, z))) return false;
      }
    }
    return true;
  }

  /** Ground that stays put: not a hole and not fragile ice. */
  private solidTile(idx: number): boolean {
    return !this.isHole(idx) && !this.fragile.isFragile(idx);
  }

  private move(input: InputFrame): void {
    const p = this.player;
    p.prevX = p.x;
    p.prevZ = p.z;
    p.prevY = p.y;
    this.home = this.world.heights ? this.world.grid.worldToIndex(p.x, p.z) : -1;
    const ice = this.onIce(p.x, p.z);
    this.applyKnockback(ice);
    let dx = input.moveX;
    let dz = input.moveZ;
    const len = Math.hypot(dx, dz);
    if (len > 1) {
      dx /= len;
      dz /= len;
    }
    const speed = this.stats.get('player.moveSpeed', PLAYER_ID);
    let vx: number;
    let vz: number;
    if (ice) {
      // Slippery ice: the controls only steer a velocity that carries over between ticks.
      vx = p.vx;
      vz = p.vz;
      if (len > 0) {
        const ex = dx * speed - vx;
        const ez = dz * speed - vz;
        const e = Math.hypot(ex, ez);
        const step = this.stats.get('ice.accel', PLAYER_ID) * DT;
        const k = e > step ? step / e : 1;
        vx += ex * k;
        vz += ez * k;
      } else {
        const v = Math.hypot(vx, vz);
        const left = Math.max(0, v - this.stats.get('ice.friction', PLAYER_ID) * DT);
        vx = v > 0 ? (vx * left) / v : 0;
        vz = v > 0 ? (vz * left) / v : 0;
      }
      // Never faster than walking: a drift (trukdis #1) still holds the elf to its speed.
      const v = Math.hypot(vx, vz);
      if (v > speed) {
        vx *= speed / v;
        vz *= speed / v;
      }
    } else {
      vx = dx * speed;
      vz = dz * speed;
    }
    if (len > 0) p.facing = Math.atan2(dx, dz);
    if (vx === 0 && vz === 0) {
      p.vx = p.vz = 0;
      this.trackTouches(0, 0);
      p.speed = Math.hypot(p.x - p.prevX, p.z - p.prevZ) / DT;
      this.checkGround();
      return;
    }
    const fromX = p.x;
    const fromZ = p.z;
    p.x += vx * DT;
    p.z += vz * DT;
    this.resolveCollisions();
    this.trackTouches(vx, vz);
    // What the walls left of the move is the velocity the next tick slides on.
    p.vx = (p.x - fromX) / DT;
    p.vz = (p.z - fromZ) / DT;
    p.speed = Math.hypot(p.x - p.prevX, p.z - p.prevZ) / DT;
    this.checkGround();
  }

  /**
   * Emits 'player:bump' when the elf runs into an obstacle he was not touching the tick before,
   * with the speed he had towards it (an ice block breaks only when hit fast).
   */
  private trackTouches(vx: number, vz: number): void {
    const p = this.player;
    const now = new Set<Obstacle>();
    for (const o of this.world.obstacles) {
      const dx = o.x - p.x;
      const dz = o.z - p.z;
      const d = Math.hypot(dx, dz);
      const touching = this.touching.has(o);
      const gap = touching ? TOUCH_GAP : CONTACT_EPSILON;
      if (d > o.r + PLAYER_RADIUS + gap || d < CONTACT_EPSILON) continue;
      now.add(o);
      const towards = (vx * dx + vz * dz) / d;
      if (!touching && towards > 0) {
        this.events.emit('player:bump', { x: o.x, z: o.z, speed: towards });
      }
    }
    this.touching = now;
  }

  private applyKnockback(ice: boolean): void {
    const p = this.player;
    if (p.pushX === 0 && p.pushZ === 0) return;
    const fromX = p.x;
    const fromZ = p.z;
    p.x += p.pushX * DT;
    p.z += p.pushZ * DT;
    this.resolveCollisions();
    // A push (a tumble, an icicle) never throws the elf into a hole, nor from firm ground onto
    // fragile ice he would lie stunned on until it broke: he stops at the edge.
    const i = this.world.grid.worldToIndex(p.x, p.z);
    const from = this.world.grid.worldToIndex(fromX, fromZ);
    const ontoIce = i !== from && this.fragile.isFragile(i) && !this.fragile.isFragile(from);
    if (i >= 0 && (this.isHole(i) || ontoIce)) {
      p.x = fromX;
      p.z = fromZ;
      p.pushX = p.pushZ = 0;
      return;
    }
    const damping = ice ? ICE_KNOCKBACK_DAMPING : KNOCKBACK_DAMPING;
    p.pushX *= damping;
    p.pushZ *= damping;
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

  private resolveObstacles(): void {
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
  }

  private insideObstacle(): boolean {
    const p = this.player;
    return this.world.obstacles.some(
      (o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r + PLAYER_RADIUS - 1e-6,
    );
  }

  /**
   * Plateau (non-walkable) tiles are solid squares: the elf slides along the cliff foot. With
   * walkable height (globe 3) a tile is solid when it cannot be stepped onto from the tile the
   * move began on: a cliff up or down, a ramp's side or a bridge's rope rail.
   */
  private resolveTiles(): void {
    const p = this.player;
    const grid = this.world.grid;
    const home = this.home;
    const homeTile = home >= 0 ? grid.pos(home) : null;
    const tx = homeTile ? homeTile.x : Math.floor(p.x + grid.radius + 0.5);
    const tz = homeTile ? homeTile.z : Math.floor(p.z + grid.radius + 0.5);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = tx + dx;
        const z = tz + dz;
        if (!grid.inGlobe(x, z)) continue;
        const i = grid.idx(x, z);
        if (home >= 0 ? openFrom(this.world, home, i) : grid.has(i, TileFlag.Walkable)) continue;
        const c = grid.tileCenter(x, z);
        const nx = Math.max(c.x - 0.5, Math.min(p.x, c.x + 0.5));
        const nz = Math.max(c.z - 0.5, Math.min(p.z, c.z + 0.5));
        const ox = p.x - nx;
        const oz = p.z - nz;
        const d = Math.hypot(ox, oz);
        if (d >= PLAYER_RADIUS) continue;
        if (d > 1e-6) {
          p.x = nx + (ox / d) * PLAYER_RADIUS;
          p.z = nz + (oz / d) * PLAYER_RADIUS;
        } else {
          // Centre inside the square (teleport): push out along the shortest side.
          const ex = p.x - c.x;
          const ez = p.z - c.z;
          if (Math.abs(ex) > Math.abs(ez)) p.x = c.x + Math.sign(ex || 1) * (0.5 + PLAYER_RADIUS);
          else p.z = c.z + Math.sign(ez || 1) * (0.5 + PLAYER_RADIUS);
        }
      }
    }
  }

  private resolveCollisions(): void {
    const p = this.player;
    // A tile push can move the elf back into a rock (a pinch): repeat until both agree, and if
    // they never do, stay where the tick started rather than inside a rock.
    let settled = false;
    for (let pass = 0; pass < COLLISION_PASSES && !settled; pass++) {
      const x = p.x;
      const z = p.z;
      this.resolveObstacles();
      this.resolveTiles();
      settled = Math.abs(p.x - x) < 1e-9 && Math.abs(p.z - z) < 1e-9;
    }
    if (!settled && this.insideObstacle()) {
      p.x = p.prevX;
      p.z = p.prevZ;
    }
    // A corner squeeze must never land him on a tile he could not step onto.
    const home = this.home;
    if (home >= 0) {
      const now = this.world.grid.worldToIndex(p.x, p.z);
      if (now >= 0 && !openFrom(this.world, home, now)) {
        p.x = p.prevX;
        p.z = p.prevZ;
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

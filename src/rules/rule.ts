import type { Object3D } from 'three';
import type { Rng } from '../core/rng';
import type { Models } from '../render/kit';
import type { EventHandler, EventKey, Events } from '../events/bus';
import type { HookFn, HookKey } from '../events/hooks';
import type { InputFrame, InputTransform } from '../input/actions';
import type { StringKey } from '../i18n';
import type { StatModifier } from '../stats/stats';
import type { Zone, ZoneQuery, ZoneSpec } from '../zones/zones';
import type { Obstacle, WorldData } from '../world/types';
import type { Interactable } from '../sim/interact';
import type { SimClock } from '../sim/clock';
import type { Scheduler } from '../sim/scheduler';

export type RuleKind = 'disruption' | 'blessing' | 'core';
export type TickPhase = 'pre' | 'post';

export interface RuleDef {
  id: string;
  kind: RuleKind;
  /** Disruption number 1..21. */
  day?: number;
  /** ISO date the disruption was posted. */
  released?: string;
  name: StringKey;
  description: StringKey;
  /** The original task text from the Grinch post. */
  task?: StringKey;
  /** Curses unlock over time: active from this globe on. */
  activation?: { fromGlobe: number };
  setup(ctx: RuleContext): void;
}

export interface HudIndicator {
  id: string;
  text: () => string;
  visible: () => boolean;
}

/** Presentation hooks; undefined in headless runs and tests. */
export interface RuleViewContext {
  /**
   * Shows `obj` in the level. At teardown it is removed and the GPU side of its geometries,
   * materials and textures is freed (kit resources marked shared are kept).
   */
  addToWorld(obj: Object3D): void;
  addIndicator(ind: HudIndicator): void;
  onFrame(fn: (alpha: number) => void): void;
  /** Runs `fn` once the models have loaded; never if the rule is switched off first. */
  withModels(fn: (models: Models) => void): void;
}

/** Implemented by the presentation layer; every call returns its undo. */
export interface ViewHost {
  /** The undo removes the object and frees its resources. */
  addToWorld(obj: Object3D): () => void;
  addIndicator(ind: HudIndicator): () => void;
  onFrame(fn: (alpha: number) => void): () => void;
  /** The undo cancels `fn` if the models have not loaded yet. */
  withModels(fn: (models: Models) => void): () => void;
}

export interface PlayerView {
  readonly x: number;
  readonly z: number;
}

/** Everything registered through this context is undone when the rule is deactivated. */
export interface RuleContext {
  readonly ruleId: string;
  readonly rng: Rng;
  readonly clock: SimClock;
  readonly world: WorldData;
  readonly player: PlayerView;
  readonly stats: { addModifier(m: Omit<StatModifier, 'source'>): void };
  readonly zones: ZoneQuery & {
    add(spec: Omit<ZoneSpec, 'source'>): Zone;
    remove(id: string): void;
  };
  readonly view: RuleViewContext | undefined;
  /** Registers a namespaced action, shared by keyboard and touch. */
  interact(item: Interactable): void;
  /** A solid footprint, removed at teardown or by calling the returned function. */
  addObstacle(obstacle: Obstacle): () => void;
  /** Events are delivered at the end of the tick they were emitted in. */
  readonly events: {
    on<K extends EventKey>(key: K, fn: EventHandler<K>): void;
    emit<K extends EventKey>(key: K, payload: Events[K]): void;
  };
  readonly input: {
    /** This tick's input after all transforms (valid from the 'pre' phase on). */
    readonly current: InputFrame;
    addTransform(t: InputTransform): void;
  };
  /** Sim-time timers, cancelled when the rule is deactivated. */
  readonly scheduler: Scheduler;
  readonly hooks: { tap<K extends HookKey>(key: K, priority: number, fn: HookFn<K>): void };
  onTick(fn: () => void, phase?: TickPhase): void;
  /** Pushes the elf with a velocity (m/s) that dies out within ~0.5 s; walls and the rim still stop it. */
  knockback(vx: number, vz: number): void;
  own(dispose: () => void): void;
}

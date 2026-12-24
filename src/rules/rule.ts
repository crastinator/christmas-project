import type { Object3D } from 'three';
import type { Rng } from '../core/rng';
import type { EventHandler, EventKey, Events } from '../events/bus';
import type { HookFn, HookKey } from '../events/hooks';
import type { Action, InputFrame, InputTransform } from '../input/actions';
import type { StringKey } from '../i18n';
import type { StatModifier } from '../stats/stats';
import type { Zone, ZoneQuery, ZoneSpec } from '../zones/zones';
import type { Obstacle, WorldData } from '../world/types';
import type { Interactable } from '../sim/interact';
import type { Prompt } from '../sim/prompt';
import type { StageMode } from '../sim/stage';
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
  /** Globes this curse is picked for, by theme (each globe holds at most its cap, curseCap). */
  activation?: { globes: readonly number[] };
  setup(ctx: RuleContext): void;
}

export interface HudIndicator {
  id: string;
  text: () => string;
  visible: () => boolean;
  /** 'pill' (default) at the top of the screen, or a spoken 'line' at its bottom. */
  style?: 'pill' | 'line';
}

/** A HUD button that presses `action`, for keyboard and touch players alike. */
export interface HudButton {
  id: string;
  label: StringKey;
  /** The key that does the same, shown to keyboard players. */
  key: StringKey;
  action: Action;
  visible: () => boolean;
}

/** A fixed framing of the globe: everything within `width` × `height` metres stays in view. */
export interface CameraShot {
  /** What the camera looks at, world metres. */
  x: number;
  y: number;
  z: number;
  /** Where the camera stands around it (radians, as `InputFrame.camAzimuth`) and how high. */
  azimuth: number;
  elevation: number;
  width: number;
  height: number;
}

/** Presentation hooks; undefined in headless runs and tests. */
export interface RuleViewContext {
  addToWorld(obj: Object3D): void;
  addIndicator(ind: HudIndicator): void;
  addButton(button: HudButton): void;
  /** `alpha` stays 1 while the rule waits: its ticks stand still, so there is nothing to blend. */
  onFrame(fn: (alpha: number) => void): void;
  /** Another rule has the stage (src/sim/stage.ts) and this one is frozen. */
  waiting(): boolean;
  /** True on the Low graphics profile: leave out particles that only decorate. */
  lowDetail(): boolean;
  /**
   * The elf as drawn this frame (place, lean, visibility), for things he carries; null until the
   * globe is built. Read only.
   */
  elf(): Object3D | null;
  /** Hides `world.trees[index]` (the rule draws its own) until switched off or the undo. */
  hideTree(index: number): () => void;
  /**
   * Asked every frame: while it returns a shot, the camera glides there and stays, and the player
   * cannot turn or zoom it; null gives the camera back.
   */
  addShot(fn: () => CameraShot | null): void;
}

/** Implemented by the presentation layer; every call returns its undo. */
export interface ViewHost {
  addToWorld(obj: Object3D): () => void;
  addIndicator(ind: HudIndicator): () => void;
  addButton(button: HudButton): () => void;
  onFrame(fn: (alpha: number) => void): () => void;
  lowDetail(): boolean;
  elf(): Object3D | null;
  hideTree(index: number): () => void;
  addShot(fn: () => CameraShot | null): () => void;
}

export interface PlayerView {
  readonly x: number;
  readonly z: number;
  /** Height of the elf's feet (metres, world y). */
  readonly y: number;
  /** Falling or hopping: nothing on the ground reaches him. */
  readonly airborne: boolean;
  /** He cannot walk now, whatever the player presses (a shake, a stun, the air, a scene). */
  readonly held: boolean;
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
    /** Moves one of the rule's own circle or rect zones. */
    move(id: string, x: number, z: number): void;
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
  /**
   * Jumps the elf to (x, z) over anything in between (Simulation.hopTo); the rule picks a spot he
   * may stand on. False while he falls or already hops.
   */
  hop(x: number, z: number): boolean;
  /**
   * Asks the player a question; the world waits until it is answered, then `onAnswer` gets the
   * chosen index. False while another question is open. Switching the rule off withdraws it.
   */
  ask(prompt: Prompt, onAnswer: (index: number) => void): boolean;
  /**
   * The stage (src/sim/stage.ts): while the rule has it, other rules are frozen, no shake starts
   * and only this rule's actions work. `take` again changes the mode; false when it is not the
   * moment, so ask again later. Switching the rule off leaves it.
   */
  readonly stage: { take(mode: StageMode): boolean; leave(): void };
  /**
   * The elf's one pair of hands: `full` while he carries anything. `hold` says when this rule's
   * thing is in them; nothing else can be picked up then.
   */
  readonly hands: { readonly full: boolean; hold(fn: () => boolean): void };
  /** Costs the elf a heart (Simulation.hurt); false in the air and within the grace after a hit. */
  hurt(): boolean;
  /** Sends the elf back to the start (Simulation.respawn with reason 'hazard'). */
  respawn(): void;
  /** Whether an enabled action (a goal's, any rule's) lies within `radius` of (x, z). */
  actionNear(x: number, z: number, radius: number): boolean;
  /**
   * Pushes the elf with a velocity (m/s) that dies out within ~0.5 s; walls and the rim still stop
   * it. Nothing happens in the air.
   */
  knockback(vx: number, vz: number): void;
  own(dispose: () => void): void;
}

import { Disposer } from '../core/disposer';
import type { Simulation } from '../sim/simulation';
import type { Scheduler, TickScheduler } from '../sim/scheduler';
import type { RuleContext, RuleDef, ViewHost } from './rule';

/** How many curses may run at once in a globe: 3 / 4 / 5 / 6 (PLAN §2). */
export function curseCap(globeIndex: number): number {
  return Math.max(3, Math.min(6, globeIndex + 2));
}

export class RuleManager {
  private readonly defs = new Map<string, RuleDef>();
  private readonly active = new Map<string, Disposer>();

  constructor(
    private readonly sim: Simulation,
    defs: readonly RuleDef[],
    private readonly view: ViewHost | undefined,
  ) {
    for (const d of defs) {
      if (this.defs.has(d.id)) throw new Error(`Duplicate rule id: ${d.id}`);
      this.defs.set(d.id, d);
    }
  }

  all(): RuleDef[] {
    return [...this.defs.values()];
  }

  activeIds(): string[] {
    return [...this.active.keys()];
  }

  isActive(id: string): boolean {
    return this.active.has(id);
  }

  /** Rules picked for this globe, in id order. */
  unlockedFor(globeIndex: number): string[] {
    return this.all()
      .filter((d) => d.activation?.globes.includes(globeIndex))
      .map((d) => d.id)
      .sort();
  }

  /**
   * The globe's picked rules. Curses beyond the globe's cap (a picking mistake) sleep, oldest
   * first; other rules do not use a slot.
   */
  defaultActiveFor(globeIndex: number): string[] {
    const unlocked = this.unlockedFor(globeIndex);
    const curses = unlocked.filter((id) => this.defs.get(id)?.kind === 'disruption');
    const sleeping = new Set(curses.slice(0, Math.max(0, curses.length - curseCap(globeIndex))));
    return unlocked.filter((id) => !sleeping.has(id));
  }

  activate(id: string): void {
    if (this.active.has(id)) return;
    const def = this.defs.get(id);
    if (!def) throw new Error(`Unknown rule: ${id}`);
    const d = new Disposer();
    this.active.set(id, d);
    try {
      def.setup(this.createContext(def, d));
    } catch (err) {
      this.active.delete(id);
      d.dispose();
      throw err;
    }
    // Setup may have switched its own rule off again; then there is nothing to announce.
    if (this.active.get(id) === d) this.sim.events.emit('rule:activated', { ruleId: id });
  }

  deactivate(id: string): void {
    const d = this.active.get(id);
    if (!d) return;
    this.active.delete(id);
    try {
      d.dispose();
    } finally {
      this.sim.events.emit('rule:deactivated', { ruleId: id });
    }
  }

  private createContext(def: RuleDef, d: Disposer): RuleContext {
    const sim = this.sim;
    const id = def.id;
    const view = this.view;
    const ownedZones = new Set<string>();
    // A context kept by a rule must not register work after teardown: nothing would undo it.
    const live = (): void => {
      if (this.active.get(id) !== d) throw new Error(`Rule ${id} is not active`);
    };
    d.add(() => {
      for (const zoneId of ownedZones) sim.zones.remove(zoneId);
      ownedZones.clear();
      sim.leaveStage(id);
    });
    return {
      ruleId: id,
      scheduler: ownedScheduler(sim.scheduler, d, live, () => sim.frozen(id)),
      input: {
        get current() {
          return sim.input;
        },
        addTransform: (t) => {
          live();
          d.add(
            sim.inputTransforms.add({
              ...t,
              apply: (frame, clock) => (sim.frozen(id) ? frame : t.apply(frame, clock)),
            }),
          );
        },
      },
      rng: sim.rng.fork(`rule:${id}`),
      clock: sim.clock,
      world: sim.world,
      player: {
        get x() {
          return sim.player.x;
        },
        get z() {
          return sim.player.z;
        },
        get y() {
          return sim.player.y;
        },
        get airborne() {
          return sim.airborne;
        },
        get held() {
          return sim.held;
        },
      },
      stats: {
        addModifier: (m) => {
          live();
          d.add(sim.stats.addModifier({ ...m, source: id }));
        },
      },
      zones: {
        add: (spec) => {
          live();
          const z = sim.zones.add({ ...spec, source: id });
          ownedZones.add(z.id);
          return z;
        },
        remove: (zoneId) => {
          if (!ownedZones.delete(zoneId)) {
            throw new Error(`Rule ${id} cannot remove zone ${zoneId} it does not own`);
          }
          sim.zones.remove(zoneId);
        },
        move: (zoneId, x, z) => {
          if (!ownedZones.has(zoneId)) {
            throw new Error(`Rule ${id} cannot move zone ${zoneId} it does not own`);
          }
          sim.zones.move(zoneId, x, z);
        },
        at: (x, z, tag) => sim.zones.at(x, z, tag),
        any: (x, z, tag) => sim.zones.any(x, z, tag),
      },
      interact: (item) => {
        live();
        const name = `${id}/${item.id}`;
        const remove = sim.interactions.add({
          id: name,
          get x() {
            return item.x;
          },
          get z() {
            return item.z;
          },
          radius: item.radius,
          verb: item.verb,
          ...(item.marker === undefined ? {} : { marker: item.marker }),
          ...(item.icon === undefined ? {} : { icon: item.icon }),
          ...(item.bars === undefined ? {} : { bars: item.bars }),
          ...(item.passive === undefined ? {} : { passive: item.passive }),
          enabled: () => item.enabled(),
          act: () => {
            item.act();
          },
        });
        d.add(() => {
          remove();
          if (sim.focus?.id === name) sim.focus = null;
        });
      },
      addObstacle: (obstacle) => {
        live();
        const footprint = { ...obstacle };
        const obstacles = sim.world.obstacles;
        obstacles.push(footprint);
        return d.add(() => {
          const i = obstacles.indexOf(footprint);
          if (i !== -1) obstacles.splice(i, 1);
        });
      },
      view: view && {
        addToWorld: (obj) => {
          live();
          d.add(view.addToWorld(obj));
        },
        addIndicator: (ind) => {
          live();
          // Its ticks stand still while it is frozen: a timed notice would stay up all that time.
          d.add(view.addIndicator({ ...ind, visible: () => !sim.frozen(id) && ind.visible() }));
        },
        addButton: (button) => {
          live();
          d.add(view.addButton(button));
        },
        onFrame: (fn) => {
          live();
          d.add(
            view.onFrame((alpha) => {
              fn(sim.frozen(id) ? 1 : alpha);
            }),
          );
        },
        waiting: () => sim.frozen(id),
        lowDetail: () => view.lowDetail(),
        elf: () => view.elf(),
        hideTree: (index) => {
          live();
          return d.add(view.hideTree(index));
        },
        addShot: (fn) => {
          live();
          d.add(view.addShot(fn));
        },
      },
      stage: {
        take: (mode) => {
          live();
          return sim.takeStage(id, mode);
        },
        leave: () => {
          sim.leaveStage(id);
        },
      },
      events: {
        on: (key, fn) => {
          live();
          d.add(sim.events.on(key, fn));
        },
        emit: (key, payload) => {
          live();
          sim.events.emit(key, payload);
        },
      },
      hooks: {
        tap: (key, priority, fn) => {
          live();
          d.add(sim.hooks.tap(key, priority, fn));
        },
      },
      onTick: (fn, phase = 'pre') => {
        live();
        d.add(
          sim.onTick(() => {
            if (!sim.frozen(id)) fn();
          }, phase),
        );
      },
      knockback: (vx, vz) => {
        live();
        sim.knockback(vx, vz);
      },
      hop: (x, z) => {
        live();
        return sim.hopTo(x, z);
      },
      ask: (prompt, onAnswer) => {
        live();
        const open = { ...prompt, onAnswer };
        if (!sim.ask(open)) return false;
        d.add(() => {
          if (sim.prompt === open) sim.prompt = null;
        });
        return true;
      },
      hands: {
        get full() {
          return sim.handsFull;
        },
        hold: (fn) => {
          live();
          d.add(sim.holdHands(fn));
        },
      },
      hurt: () => {
        live();
        return sim.hurt();
      },
      respawn: () => {
        live();
        sim.respawn('hazard');
      },
      actionNear: (x, z, radius) => {
        for (const it of sim.interactions.all()) {
          if (Math.hypot(it.x - x, it.z - z) <= radius && it.enabled()) return true;
        }
        return false;
      },
      own: (fn) => {
        live();
        d.add(fn);
      },
    };
  }
}

/** Cancels the rule's pending timers on teardown without keeping fired one-shots around. */
function ownedScheduler(
  base: TickScheduler,
  d: Disposer,
  live: () => void,
  frozen: () => boolean,
): Scheduler {
  const pending = new Set<() => void>();
  d.add(() => {
    for (const cancel of pending) cancel();
    pending.clear();
  });
  return {
    after: (seconds, fn) => {
      live();
      const cancel = base.after(
        seconds,
        () => {
          pending.delete(cancel);
          fn();
        },
        frozen,
      );
      pending.add(cancel);
      return () => {
        pending.delete(cancel);
        cancel();
      };
    },
    every: (seconds, fn) => {
      live();
      const cancel = base.every(seconds, fn, frozen);
      pending.add(cancel);
      return () => {
        pending.delete(cancel);
        cancel();
      };
    },
  };
}

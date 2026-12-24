import { describe, expect, it } from 'vitest';
import { solveGoal, useAt } from '../debug/autoplay';
import { MAX_HEARTS, Simulation } from '../sim/simulation';
import type { PlayerView, RuleDef, ViewHost } from './rule';

function rule(id: string, setup: RuleDef['setup']): RuleDef {
  return { id, kind: 'core', name: 'game.title', description: 'game.title', setup };
}

describe('RuleManager', () => {
  it('rolls back a rule whose setup throws halfway', () => {
    let fail = true;
    const flaky = rule('flaky', (ctx) => {
      ctx.stats.addModifier({
        id: 'flaky:slow',
        stat: 'player.moveSpeed',
        phase: 'mul',
        op: 'mul',
        value: 0.5,
      });
      ctx.zones.add({ tags: ['x'], shape: { kind: 'circle', x: 0, z: 0, r: 1 } });
      ctx.onTick(() => undefined);
      if (fail) throw new Error('boom');
    });
    const sim = new Simulation({ seed: 1, rules: [flaky], activeRules: [] });

    expect(() => {
      sim.rules.activate('flaky');
    }).toThrow('boom');
    expect(sim.rules.isActive('flaky')).toBe(false);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.zones.all().length).toBe(0);
    expect(sim.tickHookCount()).toBe(0);

    fail = false;
    sim.rules.activate('flaky');
    expect(sim.rules.isActive('flaky')).toBe(true);
    expect(sim.stats.get('player.moveSpeed')).toBe(2);
  });

  it('shows the trees a rule hid again when it is switched off', () => {
    const hidden = new Set<number>();
    const undo = (): void => undefined;
    const view: ViewHost = {
      addToWorld: () => undo,
      addIndicator: () => undo,
      addButton: () => undo,
      addShot: () => undo,
      onFrame: () => undo,
      lowDetail: () => false,
      elf: () => null,
      hideTree: (index) => {
        hidden.add(index);
        return () => hidden.delete(index);
      },
    };
    const r = rule('hider', (ctx) => {
      ctx.view?.hideTree(3);
      ctx.view?.hideTree(5);
    });
    const sim = new Simulation({ seed: 1, rules: [r], activeRules: ['hider'], view });
    expect([...hidden]).toEqual([3, 5]);
    sim.rules.deactivate('hider');
    expect(hidden.size).toBe(0);
  });

  it('a thing in the hands of the elf keeps the goals’ things out of them', () => {
    let held = true;
    let full: (() => boolean) | undefined;
    const r = rule('holder', (ctx) => {
      ctx.hands.hold(() => held);
      full = () => ctx.hands.full;
    });
    const sim = new Simulation({ seed: 8, rules: [r], activeRules: ['holder'] });
    solveGoal(sim, 'lights');
    const present = sim.interactions.get('presents/present:0');
    expect(full?.()).toBe(true);
    expect(present?.enabled()).toBe(false);
    held = false;
    expect(full?.()).toBe(false);
    expect(present?.enabled()).toBe(true);
    expect(useAt(sim, 'presents/present:0')).toBe(true);
    expect(full?.()).toBe(true);
    held = true;
    sim.rules.deactivate('holder');
    sim.goals?.runtime('deliver')?.dropCarried(0, 0);
    expect(sim.handsFull).toBe(false);
  });

  it('an action that bars a place is the only one there until it is switched off', () => {
    let barring = true;
    const r = rule('guard', (ctx) => {
      ctx.interact({
        id: 'guard',
        x: 0,
        z: 0,
        radius: 1.3,
        bars: 0.45,
        verb: 'act.talk',
        enabled: () => barring,
        act: () => undefined,
      });
    });
    const sim = new Simulation({ seed: 1, rules: [r], activeRules: ['guard'] });
    const door = { id: 'door', x: 0, z: 0, radius: 1.35, verb: 'act.deliver' as const };
    sim.interactions.add({ ...door, enabled: () => true, act: () => undefined });
    sim.interactions.add({
      ...door,
      id: 'lamp',
      x: 0.6,
      enabled: () => true,
      act: () => undefined,
    });
    const at = (x: number) => sim.interactions.nearest(x, 0)?.id;
    expect(at(-1)).toBe('guard/guard');
    // Past the guard's own reach but within the door's: still nothing.
    expect(at(-1.32)).toBeUndefined();
    expect(at(0.6)).toBe('lamp');
    barring = false;
    expect(at(-1)).toBe('door');
  });

  it('tells rules when the elf is in the air or cannot walk', () => {
    let elf: PlayerView | undefined;
    const r = rule('watcher', (ctx) => {
      elf = ctx.player;
    });
    const sim = new Simulation({ seed: 1, rules: [r], activeRules: ['watcher'] });
    sim.advance(1);
    expect([elf?.airborne, elf?.held]).toEqual([false, false]);
    sim.stun(0.1);
    expect([elf?.airborne, elf?.held]).toEqual([false, true]);
    sim.advance(10);
    sim.hopTo(sim.player.x + 1, sim.player.z);
    expect([elf?.airborne, elf?.held]).toEqual([true, true]);
  });

  it('owns interactables and removable obstacles', () => {
    let used = 0;
    let open = () => {};
    const r = rule('example', (ctx) => {
      open = ctx.addObstacle({ x: 2, z: 2, r: 0.6 });
      ctx.interact({
        id: 'key',
        ...ctx.world.spawn,
        radius: 1,
        verb: 'act.pickup',
        enabled: () => true,
        act: () => {
          used++;
        },
      });
    });
    const sim = new Simulation({ seed: 1, rules: [r], activeRules: [] });
    const original = [...sim.world.obstacles];
    sim.rules.activate('example');
    expect(sim.world.obstacles).toHaveLength(original.length + 1);
    sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
    expect(used).toBe(1);
    expect(sim.focus?.id).toBe('example/key');
    open();
    open();
    expect(sim.world.obstacles).toEqual(original);
    sim.rules.deactivate('example');
    expect(sim.interactions.get('example/key')).toBeUndefined();
    expect(sim.focus).toBeNull();
    sim.rules.activate('example');
    sim.rules.deactivate('example');
    expect(sim.world.obstacles).toEqual(original);
  });

  it('a globe over its cap of five lets its oldest picked curses sleep', () => {
    const rules: RuleDef[] = Array.from({ length: 7 }, (_, i) => ({
      ...rule(`curse-${i}`, () => undefined),
      kind: 'disruption',
      activation: { globes: i === 6 ? [4] : [3] },
    }));
    const sim = new Simulation({ seed: 0, globeIndex: 3, rules });
    expect(sim.rules.activeIds()).toEqual(['curse-1', 'curse-2', 'curse-3', 'curse-4', 'curse-5']);
    expect(sim.rules.unlockedFor(3)).toHaveLength(6);
  });

  it("doesn't let a rule remove another rule's zones", () => {
    let otherZone = '';
    const a = rule('a', (ctx) => {
      otherZone = ctx.zones.add({ tags: ['a'], shape: { kind: 'circle', x: 0, z: 0, r: 1 } }).id;
    });
    const b = rule('b', (ctx) => {
      expect(() => {
        ctx.zones.remove(otherZone);
      }).toThrow();
    });
    const sim = new Simulation({ seed: 1, rules: [a, b], activeRules: ['a', 'b'] });
    expect(sim.zones.all('a').length).toBe(1);
  });

  it("doesn't remove a zone that reuses an id after its owner removed it", () => {
    const a = rule('a', (ctx) => {
      const z = ctx.zones.add({
        id: 'shared',
        tags: ['a'],
        shape: { kind: 'circle', x: 0, z: 0, r: 1 },
      });
      ctx.zones.remove(z.id);
    });
    const b = rule('b', (ctx) => {
      ctx.zones.add({ id: 'shared', tags: ['b'], shape: { kind: 'circle', x: 0, z: 0, r: 1 } });
    });
    const sim = new Simulation({ seed: 1, rules: [a, b], activeRules: ['a', 'b'] });
    sim.rules.deactivate('a');
    expect(sim.zones.all('b').length).toBe(1);
  });
});

describe('a deactivated rule context', () => {
  it('costs the elf a heart through the simulation, once per grace', () => {
    let hit: (() => boolean) | undefined;
    const hitter = rule('hitter', (ctx) => {
      hit = () => ctx.hurt();
    });
    const sim = new Simulation({ seed: 1, rules: [hitter], activeRules: ['hitter'] });
    expect(hit?.()).toBe(true);
    expect(hit?.()).toBe(false);
    expect(sim.hearts).toBe(MAX_HEARTS - 1);
    sim.rules.deactivate('hitter');
    expect(() => hit?.()).toThrow(/not active/);
  });

  it('sends the elf back to the start as a hazard, past the respawn hook', () => {
    let send: (() => void) | undefined;
    const sender = rule('sender', (ctx) => {
      send = () => {
        ctx.respawn();
      };
    });
    const sim = new Simulation({ seed: 1, rules: [sender], activeRules: ['sender'] });
    const seen: string[] = [];
    sim.events.on('player:respawn', (e) => seen.push(e.reason));
    sim.teleport(sim.world.spawn.x + 3, sim.world.spawn.z);
    send?.();
    expect(sim.player.x).toBe(sim.world.spawn.x);
    expect(sim.player.z).toBe(sim.world.spawn.z);
    sim.advance(1);
    expect(seen).toEqual(['hazard']);
    sim.rules.deactivate('sender');
    expect(() => {
      send?.();
    }).toThrow(/not active/);
  });

  it('asks the player through the simulation and withdraws the question when switched off', () => {
    let ask: (() => boolean) | undefined;
    const got: number[] = [];
    const asker = rule('asker', (ctx) => {
      ask = () =>
        ctx.ask(
          {
            title: 'pause.title',
            question: 'pause.title',
            answers: ['pause.resume', 'pause.quit'],
          },
          (i) => got.push(i),
        );
    });
    const sim = new Simulation({ seed: 1, rules: [asker], activeRules: ['asker'] });
    expect(ask?.()).toBe(true);
    expect(sim.prompt?.answers).toEqual(['pause.resume', 'pause.quit']);
    expect(ask?.()).toBe(false);
    sim.answer(0);
    expect(got).toEqual([0]);
    expect(ask?.()).toBe(true);
    sim.rules.deactivate('asker');
    expect(sim.prompt).toBeNull();
    const at = sim.clock.tick;
    sim.advance(1);
    expect(sim.clock.tick).toBe(at + 1);
  });

  it('moves only the zones a rule owns', () => {
    let move: ((id: string) => void) | undefined;
    let own = '';
    const mover = rule('mover', (ctx) => {
      own = ctx.zones.add({ tags: ['m'], shape: { kind: 'circle', x: 0, z: 0, r: 1 } }).id;
      move = (id) => {
        ctx.zones.move(id, 2, 0);
      };
    });
    const sim = new Simulation({ seed: 1, rules: [mover], activeRules: ['mover'] });
    const other = sim.zones.add({
      tags: ['o'],
      shape: { kind: 'circle', x: 0, z: 0, r: 1 },
      source: 'x',
    });
    move?.(own);
    expect(sim.zones.any(2, 0, 'm')).toBe(true);
    expect(() => move?.(other.id)).toThrow(/does not own/);
  });

  it('refuses new registrations, so nothing outlives the rule', () => {
    let saved: Parameters<RuleDef['setup']>[0] | undefined;
    let lateTimer: unknown = null;
    const r = rule('kept', (ctx) => {
      saved = ctx;
      ctx.scheduler.after(0.1, () => {
        sim.rules.deactivate('kept');
        try {
          ctx.scheduler.every(1, () => undefined);
        } catch (err) {
          lateTimer = err;
        }
      });
    });
    const sim = new Simulation({ seed: 1, rules: [r], activeRules: ['kept'] });
    sim.advance(10);
    expect(sim.rules.isActive('kept')).toBe(false);
    expect(String(lateTimer)).toMatch(/not active/);
    const ctx = saved;
    if (!ctx) throw new Error('setup did not run');
    expect(() => {
      ctx.onTick(() => undefined);
    }).toThrow(/not active/);
    expect(() => {
      ctx.events.on('player:respawn', () => undefined);
    }).toThrow(/not active/);
    expect(() => {
      ctx.hooks.tap('respawn:before', 0, () => undefined);
    }).toThrow(/not active/);
    expect(() => {
      ctx.input.addTransform({ id: 'late', priority: 0, apply: (f) => f });
    }).toThrow(/not active/);
    expect(() =>
      ctx.zones.add({ tags: ['x'], shape: { kind: 'circle', x: 0, z: 0, r: 1 } }),
    ).toThrow(/not active/);
    expect(sim.scheduler.count()).toBe(0);
    expect(sim.tickHookCount()).toBe(0);
    expect(sim.inputTransforms.count()).toBe(0);
    expect(sim.zones.all().length).toBe(0);
  });
});

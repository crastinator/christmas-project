import { describe, expect, it } from 'vitest';
import type { RuleDef } from '../rules/rule';
import { PLAYER_ID, Simulation } from '../sim/simulation';
import { EventBus } from './bus';
import { HookBus } from './hooks';

function rule(id: string, setup: RuleDef['setup']): RuleDef {
  return { id, kind: 'core', name: 'game.title', description: 'game.title', setup };
}

describe('EventBus', () => {
  it('queues events until flush and delivers them in emit order', () => {
    const bus = new EventBus();
    const seen: string[] = [];
    bus.on('rule:activated', (e) => seen.push(`a:${e.ruleId}`));
    bus.on('rule:deactivated', (e) => seen.push(`d:${e.ruleId}`));
    bus.emit('rule:activated', { ruleId: 'x' });
    bus.emit('rule:deactivated', { ruleId: 'y' });
    bus.emit('rule:activated', { ruleId: 'z' });
    expect(seen).toEqual([]);
    bus.flush();
    expect(seen).toEqual(['a:x', 'd:y', 'a:z']);
  });

  it('defers events emitted by a handler to the next flush', () => {
    const bus = new EventBus();
    let n = 0;
    bus.on('rule:activated', () => {
      n++;
      bus.emit('rule:activated', { ruleId: 'again' });
    });
    bus.emit('rule:activated', { ruleId: 'first' });
    bus.flush();
    expect(n).toBe(1);
    expect(bus.pending).toBe(1);
    bus.flush();
    expect(n).toBe(2);
  });

  it('unsubscribes once, even when the undo is called twice', () => {
    const bus = new EventBus();
    const off = bus.on('rule:activated', () => undefined);
    bus.on('rule:activated', () => undefined);
    off();
    off();
    expect(bus.listenerCount()).toBe(1);
  });
});

describe('HookBus', () => {
  it('runs taps by priority, then tap order, and returns the changed payload', () => {
    const hooks = new HookBus();
    const order: string[] = [];
    hooks.tap('respawn:before', 10, (e) => {
      order.push('late');
      e.x += 1;
    });
    hooks.tap('respawn:before', 0, (e) => {
      order.push('early');
      e.x = 5;
    });
    hooks.tap('respawn:before', 10, () => order.push('late2'));
    const out = hooks.run('respawn:before', { reason: 'manual', x: 0, z: 0 });
    expect(order).toEqual(['early', 'late', 'late2']);
    expect(out.x).toBe(6);
  });
});

describe('Simulation events', () => {
  it('emits zone enter and exit for the player at the end of the tick', () => {
    const sim = new Simulation({ seed: 3, activeRules: [] });
    sim.zones.add({
      id: 'z',
      tags: ['t'],
      shape: { kind: 'circle', x: 5, z: 0, r: 1 },
      source: 'test',
    });
    const seen: string[] = [];
    sim.events.on('zone:enter', (e) =>
      seen.push(`enter:${e.zoneId}:${e.entityId}:${e.tags.join()}`),
    );
    sim.events.on('zone:exit', (e) => seen.push(`exit:${e.zoneId}`));
    sim.teleport(5, 0);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(seen).toEqual([`enter:z:${PLAYER_ID}:t`]);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(seen.length).toBe(1);
    sim.zones.remove('z');
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(seen).toEqual([`enter:z:${PLAYER_ID}:t`, 'exit:z']);
  });

  it('respawns at the spawn point unless a hook moves the target', () => {
    const sim = new Simulation({ seed: 3, activeRules: [] });
    const seen: { reason: string; x: number; z: number }[] = [];
    sim.events.on('player:respawn', (e) => seen.push(e));
    sim.teleport(4, 4);
    sim.respawn('manual');
    expect([sim.player.x, sim.player.z]).toEqual([sim.world.spawn.x, sim.world.spawn.z]);

    const off = sim.hooks.tap('respawn:before', 0, (e) => {
      e.x = 1;
      e.z = -1;
    });
    sim.respawn('stuck');
    expect([sim.player.x, sim.player.z]).toEqual([1, -1]);
    off();
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(seen).toEqual([
      { reason: 'manual', x: sim.world.spawn.x, z: sim.world.spawn.z },
      { reason: 'stuck', x: 1, z: -1 },
    ]);
  });

  it('announces rule activation and removes rule listeners and taps on deactivation', () => {
    let heard = 0;
    const r = rule('listener', (ctx) => {
      ctx.events.on('player:respawn', () => {
        heard++;
      });
      ctx.hooks.tap('respawn:before', 0, () => undefined);
    });
    const sim = new Simulation({ seed: 1, rules: [r], activeRules: [] });
    const log: string[] = [];
    sim.events.on('rule:activated', (e) => log.push(`on:${e.ruleId}`));
    sim.events.on('rule:deactivated', (e) => log.push(`off:${e.ruleId}`));
    const baseListeners = sim.events.listenerCount();

    sim.rules.activate('listener');
    sim.respawn('manual');
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(heard).toBe(1);

    sim.rules.deactivate('listener');
    sim.respawn('manual');
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(heard).toBe(1);
    expect(sim.events.listenerCount()).toBe(baseListeners);
    expect(sim.hooks.tapCount()).toBe(0);
    expect(log).toEqual(['on:listener', 'off:listener']);
  });
});

describe('teardown during dispatch', () => {
  it('skips a hook whose rule an earlier hook switched off', () => {
    const victim = rule('victim', (ctx) => {
      ctx.hooks.tap('respawn:before', 10, (e) => {
        e.x = 99;
      });
    });
    const killer = rule('killer', (ctx) => {
      ctx.hooks.tap('respawn:before', 0, () => {
        sim.rules.deactivate('victim');
      });
    });
    const sim = new Simulation({
      seed: 1,
      rules: [killer, victim],
      activeRules: ['killer', 'victim'],
    });
    sim.respawn('manual');
    expect(sim.player.x).toBe(sim.world.spawn.x);
  });

  it('skips a listener removed earlier in the same dispatch', () => {
    let heard = 0;
    const victim = rule('victim', (ctx) => {
      ctx.events.on('player:respawn', () => heard++);
    });
    const killer = rule('killer', (ctx) => {
      ctx.events.on('player:respawn', () => {
        sim.rules.deactivate('victim');
      });
    });
    const sim = new Simulation({
      seed: 1,
      rules: [killer, victim],
      activeRules: ['killer', 'victim'],
    });
    sim.respawn('manual');
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(heard).toBe(0);
  });

  it('skips a tick hook removed earlier in the same tick', () => {
    let ticked = 0;
    const victim = rule('victim', (ctx) => {
      ctx.onTick(() => ticked++, 'post');
    });
    const sim = new Simulation({ seed: 1, rules: [victim], activeRules: [] });
    sim.onTick(() => {
      sim.rules.deactivate('victim');
    }, 'post');
    sim.rules.activate('victim');
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(ticked).toBe(0);
  });
});

describe('failures during delivery', () => {
  it('a throwing listener does not lose the rest of the batch', () => {
    const bus = new EventBus();
    const seen: string[] = [];
    bus.on('rule:activated', (e) => {
      if (e.ruleId === 'bad') throw new Error('listener failed');
      seen.push(e.ruleId);
    });
    bus.emit('rule:activated', { ruleId: 'a' });
    bus.emit('rule:activated', { ruleId: 'bad' });
    bus.emit('rule:activated', { ruleId: 'c' });
    expect(() => {
      bus.flush();
    }).toThrow('listener failed');
    bus.emit('rule:activated', { ruleId: 'd' });
    bus.flush();
    expect(seen).toEqual(['a', 'c', 'd']);
  });

  it('a switched-off context cannot emit, and a rule that turns itself off in setup is not announced', () => {
    let saved: Parameters<RuleDef['setup']>[0] | undefined;
    const quitter = rule('quitter', (ctx) => {
      saved = ctx;
      sim.rules.deactivate('quitter');
    });
    const sim = new Simulation({ seed: 1, rules: [quitter], activeRules: [] });
    const log: string[] = [];
    sim.events.on('rule:activated', (e) => log.push(`on:${e.ruleId}`));
    sim.events.on('rule:deactivated', (e) => log.push(`off:${e.ruleId}`));
    sim.rules.activate('quitter');
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(log).toEqual(['off:quitter']);
    const ctx = saved;
    if (!ctx) throw new Error('setup did not run');
    expect(() => {
      ctx.events.emit('player:respawn', { reason: 'manual', x: 0, z: 0 });
    }).toThrow(/not active/);
  });

  it('a failing cleanup still detaches the rest and announces the deactivation', () => {
    let heard = 0;
    const r = rule('fragile', (ctx) => {
      ctx.events.on('player:respawn', () => heard++);
      ctx.own(() => {
        throw new Error('cleanup failed');
      });
    });
    const sim = new Simulation({ seed: 1, rules: [r], activeRules: ['fragile'] });
    const log: string[] = [];
    sim.events.on('rule:deactivated', (e) => log.push(e.ruleId));
    expect(() => {
      sim.rules.deactivate('fragile');
    }).toThrow('cleanup failed');
    sim.respawn('manual');
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(heard).toBe(0);
    expect(log).toEqual(['fragile']);
  });
});

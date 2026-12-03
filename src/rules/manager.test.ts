import { describe, expect, it } from 'vitest';
import { Simulation } from '../sim/simulation';
import type { RuleDef } from './rule';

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

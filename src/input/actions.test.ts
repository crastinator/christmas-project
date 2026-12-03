import { describe, expect, it } from 'vitest';
import { DT } from '../core/loop';
import type { RuleDef } from '../rules/rule';
import { MutableClock } from '../sim/clock';
import { Simulation } from '../sim/simulation';
import { InputTransforms, wasPressed, type Action, type InputFrame } from './actions';

describe('InputTransforms', () => {
  it('applies transforms by priority, ties by id, and removes them', () => {
    const list = new InputTransforms();
    const log: string[] = [];
    const tag =
      (name: string) =>
      (f: InputFrame): InputFrame => {
        log.push(name);
        return f;
      };
    list.add({ id: 'b', priority: 1, apply: tag('b') });
    const offA = list.add({ id: 'a', priority: 1, apply: tag('a') });
    list.add({ id: 'z', priority: 0, apply: tag('z') });
    list.apply({ moveX: 0, moveZ: 0 }, new MutableClock());
    expect(log).toEqual(['z', 'a', 'b']);
    expect(() => list.add({ id: 'a', priority: 5, apply: tag('a') })).toThrow();
    offA();
    expect(list.count()).toBe(2);
  });

  it('reads edge-triggered actions', () => {
    const pressed = new Set<Action>(['interact']);
    expect(wasPressed({ moveX: 0, moveZ: 0, pressed }, 'interact')).toBe(true);
    expect(wasPressed({ moveX: 0, moveZ: 0, pressed }, 'useTool')).toBe(false);
    expect(wasPressed({ moveX: 0, moveZ: 0 }, 'interact')).toBe(false);
  });
});

describe('input transforms in rules', () => {
  const reversed: RuleDef = {
    id: 'reversed',
    kind: 'core',
    name: 'game.title',
    description: 'game.title',
    setup(ctx) {
      ctx.input.addTransform({
        id: 'reversed:flip',
        priority: 0,
        apply: (f) => ({ ...f, moveX: -f.moveX, moveZ: -f.moveZ }),
      });
    },
  };

  it('bends movement exactly and stops when the rule is switched off', () => {
    const sim = new Simulation({ seed: 5, rules: [reversed], activeRules: ['reversed'] });
    sim.teleport(-2, 6);
    sim.advance(30, { moveX: -1, moveZ: 0 });
    expect(sim.player.x).toBeCloseTo(-2 + 4 * 30 * DT, 9);

    sim.rules.deactivate('reversed');
    expect(sim.inputTransforms.count()).toBe(0);
    sim.teleport(-2, 6);
    sim.advance(30, { moveX: 1, moveZ: 0 });
    expect(sim.player.x).toBeCloseTo(-2 + 4 * 30 * DT, 9);
  });

  it('lets rules see this tick’s pressed actions from the pre phase', () => {
    const seen: boolean[] = [];
    const listener: RuleDef = {
      id: 'listener',
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      setup(ctx) {
        ctx.onTick(() => seen.push(wasPressed(ctx.input.current, 'interact')), 'pre');
      },
    };
    const sim = new Simulation({ seed: 1, rules: [listener], activeRules: ['listener'] });
    sim.tick({ moveX: 0, moveZ: 0, pressed: new Set<Action>(['interact']) });
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(seen).toEqual([true, false]);
  });
});

describe('shared input frames', () => {
  it('a transform that edits its argument cannot change IDLE or the caller’s frame', () => {
    const rule: RuleDef = {
      id: 'mutator',
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      setup(ctx) {
        ctx.input.addTransform({
          id: 'mutator:push',
          priority: 0,
          apply: (f) => {
            f.moveX = 1;
            return f;
          },
        });
      },
    };
    const sim = new Simulation({ seed: 5, rules: [rule], activeRules: ['mutator'] });
    const frame: InputFrame = { moveX: 0, moveZ: 0 };
    sim.tick(frame);
    sim.advance(5);
    expect(frame.moveX).toBe(0);
    sim.rules.deactivate('mutator');
    sim.teleport(-2, 6);
    sim.advance(30);
    expect([sim.player.x, sim.player.z]).toEqual([-2, 6]);
  });
});

describe('transforms removed mid-pass', () => {
  it('skip a transform whose rule an earlier transform switched off', () => {
    const victim: RuleDef = {
      id: 'victim',
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      setup(ctx) {
        ctx.input.addTransform({
          id: 'victim:push',
          priority: 1,
          apply: (f) => ({ ...f, moveX: 1 }),
        });
      },
    };
    const killer: RuleDef = {
      id: 'killer',
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      setup(ctx) {
        ctx.input.addTransform({
          id: 'killer:off',
          priority: 0,
          apply: (f) => {
            sim.rules.deactivate('victim');
            return f;
          },
        });
      },
    };
    const sim = new Simulation({
      seed: 5,
      rules: [killer, victim],
      activeRules: ['killer', 'victim'],
    });
    sim.teleport(-2, 6);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect([sim.player.x, sim.player.z]).toEqual([-2, 6]);
  });
});

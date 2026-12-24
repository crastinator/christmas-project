import { describe, expect, it } from 'vitest';
import type { RuleContext, RuleDef } from '../rules/rule';
import { Simulation } from './simulation';

const PRESS = { moveX: 0, moveZ: 0, pressed: new Set(['interact'] as const) };

/** Two rules: `owner` takes the stage, `other` counts everything that reaches it. */
function setup() {
  const contexts = new Map<string, RuleContext>();
  const seen = { ticks: 0, timer: 0, used: '' };
  const rule = (id: string, extra: (ctx: RuleContext) => void): RuleDef => ({
    id,
    kind: 'core',
    name: 'game.title',
    description: 'game.title',
    setup: (ctx) => {
      contexts.set(id, ctx);
      ctx.interact({
        id: 'use',
        ...ctx.world.spawn,
        radius: 1,
        verb: 'act.read',
        enabled: () => true,
        act: () => {
          seen.used = id;
        },
      });
      extra(ctx);
    },
  });
  const other = rule('other', (ctx) => {
    ctx.onTick(() => {
      seen.ticks++;
    });
    ctx.scheduler.after(1, () => {
      seen.timer = ctx.clock.tick;
    });
    ctx.input.addTransform({
      id: 'mirror',
      priority: 0,
      apply: (f) => ({ ...f, moveX: -f.moveX }),
    });
  });
  const owner = rule('owner', () => undefined);
  const sim = new Simulation({ seed: 1, rules: [other, owner], activeRules: ['other', 'owner'] });
  const ctx = contexts.get('owner');
  const rival = contexts.get('other');
  if (!ctx || !rival) throw new Error('rules not set up');
  return { sim, seen, stage: ctx.stage, rival: rival.stage };
}

describe('the stage', () => {
  it('freezes other rules: no ticks, no transforms, and timers fire that much later', () => {
    const { sim, seen, stage } = setup();
    sim.advance(10);
    expect(seen.ticks).toBe(10);
    expect(stage.take('play')).toBe(true);
    const x = sim.player.x;
    sim.advance(100, { moveX: 0.1, moveZ: 0 });
    expect(seen.ticks).toBe(10);
    expect(seen.timer).toBe(0);
    expect(sim.player.x).toBeGreaterThan(x);
    stage.leave();
    sim.advance(60);
    expect(seen.ticks).toBe(70);
    expect(seen.timer).toBe(160);
  });

  it("hides other rules' indicators until the stage is free again", () => {
    const shown = new Map<string, () => boolean>();
    const none = () => () => undefined;
    const rule = (id: string): RuleDef => ({
      id,
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      setup: (ctx) => {
        ctx.view?.addIndicator({ id, text: () => id, visible: () => true });
        if (id === 'owner') stage = ctx.stage;
      },
    });
    let stage: RuleContext['stage'] | undefined;
    const sim = new Simulation({
      seed: 1,
      rules: [rule('other'), rule('owner')],
      activeRules: ['other', 'owner'],
      view: {
        addToWorld: none,
        addIndicator: (ind) => {
          shown.set(ind.id, ind.visible);
          return () => undefined;
        },
        addButton: none,
        onFrame: none,
        lowDetail: () => false,
        elf: () => null,
        hideTree: none,
        addShot: none,
      },
    });
    sim.advance(1);
    const visible = () => [...shown].filter(([, on]) => on()).map(([id]) => id);
    expect(visible()).toEqual(['other', 'owner']);
    stage?.take('play');
    expect(visible()).toEqual(['owner']);
    stage?.leave();
    expect(visible()).toEqual(['other', 'owner']);
  });

  it("only the owner's actions work, and none while the controls are locked", () => {
    const { sim, seen, stage } = setup();
    sim.tick(PRESS);
    expect(seen.used).toBe('other');
    stage.take('play');
    sim.tick(PRESS);
    expect(seen.used).toBe('owner');
    seen.used = '';
    for (const mode of ['scene', 'watch'] as const) {
      stage.take(mode);
      const { x } = sim.player;
      sim.tick({ ...PRESS, moveX: 1 });
      expect(sim.player.x).toBe(x);
      expect(sim.focus).toBeNull();
      expect(seen.used).toBe('');
    }
  });

  it('no shake starts on the stage; the due one comes right after', () => {
    const { sim, stage } = setup();
    if (!sim.goals) throw new Error('no goals');
    stage.take('play');
    sim.goals.cheer = 40;
    sim.advance(200);
    expect(sim.shake.phase).toBe('idle');
    // Nor one asked for from the debug panel.
    sim.shake.force();
    expect(sim.shake.phase).toBe('idle');
    stage.leave();
    sim.advance(1);
    expect(sim.shake.phase).toBe('warn');
    // And during a shake nobody gets the stage.
    expect(stage.take('scene')).toBe(false);
  });

  it('has one owner, waits for an elf who can move, and is left when the rule goes off', () => {
    const { sim, stage, rival } = setup();
    sim.stun(0.5);
    expect(stage.take('scene')).toBe(false);
    sim.advance(30);
    expect(stage.take('scene')).toBe(true);
    expect(rival.take('scene')).toBe(false);
    rival.leave();
    expect(sim.stage?.owner).toBe('owner');
    sim.rules.deactivate('owner');
    expect(sim.stage).toBeNull();
  });
});

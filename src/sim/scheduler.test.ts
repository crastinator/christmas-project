import { describe, expect, it } from 'vitest';
import type { RuleDef } from '../rules/rule';
import { MutableClock } from './clock';
import { secondsToTicks, TickScheduler } from './scheduler';
import { Simulation } from './simulation';

function stepper(): { clock: MutableClock; s: TickScheduler; step: (n: number) => void } {
  const clock = new MutableClock();
  const s = new TickScheduler(clock);
  const step = (n: number): void => {
    for (let i = 0; i < n; i++) {
      s.run();
      clock.tick++;
    }
  };
  return { clock, s, step };
}

describe('TickScheduler', () => {
  it('converts seconds to whole ticks, never fewer than one', () => {
    expect(secondsToTicks(1)).toBe(60);
    expect(secondsToTicks(0.5)).toBe(30);
    expect(secondsToTicks(0)).toBe(1);
    expect(() => secondsToTicks(-1)).toThrow();
    expect(() => secondsToTicks(Number.NaN)).toThrow();
  });

  it('a timer frozen by another one of the same tick waits', () => {
    const { s, step } = stepper();
    let frozen = false;
    const fired: string[] = [];
    s.after(0.5, () => {
      fired.push('first');
      frozen = true;
    });
    s.after(
      0.5,
      () => fired.push('second'),
      () => frozen,
    );
    step(100);
    expect(fired).toEqual(['first']);
    frozen = false;
    step(1);
    expect(fired).toEqual(['first', 'second']);
  });

  it('fires a one-shot exactly once, on the tick it is due', () => {
    const { clock, s, step } = stepper();
    const fired: number[] = [];
    s.after(0.5, () => fired.push(clock.tick));
    step(30);
    expect(fired).toEqual([]);
    step(1);
    expect(fired).toEqual([30]);
    step(100);
    expect(fired).toEqual([30]);
    expect(s.count()).toBe(0);
  });

  it('repeats every interval and stops when cancelled', () => {
    const { clock, s, step } = stepper();
    const fired: number[] = [];
    const cancel = s.every(0.25, () => fired.push(clock.tick));
    step(61);
    expect(fired).toEqual([15, 30, 45, 60]);
    cancel();
    step(60);
    expect(fired.length).toBe(4);
    expect(s.count()).toBe(0);
  });

  it('orders timers due on the same tick by creation, and skips one cancelled by an earlier one', () => {
    const { s, step } = stepper();
    const order: string[] = [];
    s.after(1, () => order.push('a'));
    s.after(1, () => {
      order.push('b');
      cancelC();
    });
    const cancelC = s.after(1, () => order.push('c'));
    s.after(1, () => order.push('d'));
    step(61);
    expect(order).toEqual(['a', 'b', 'd']);
  });

  it('runs a timer added by another timer no earlier than the next tick', () => {
    const { clock, s, step } = stepper();
    const fired: number[] = [];
    s.after(0, () => s.after(0, () => fired.push(clock.tick)));
    step(3);
    expect(fired).toEqual([2]);
  });
});

describe('Scheduler in rules', () => {
  it('runs on sim time and cancels pending timers when the rule is switched off', () => {
    let ticks = 0;
    let once = 0;
    const rule: RuleDef = {
      id: 'timers',
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      setup(ctx) {
        ctx.scheduler.every(1, () => ticks++);
        ctx.scheduler.after(0.1, () => once++);
        ctx.scheduler.after(100, () => once++);
      },
    };
    const sim = new Simulation({ seed: 1, rules: [rule], activeRules: ['timers'] });
    sim.advance(181);
    expect(ticks).toBe(3);
    expect(once).toBe(1);
    expect(sim.scheduler.count()).toBe(2);
    sim.rules.deactivate('timers');
    expect(sim.scheduler.count()).toBe(0);
    sim.advance(600);
    expect(ticks).toBe(3);
  });
});

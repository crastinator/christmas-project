import { describe, expect, it } from 'vitest';
import type { StringKey } from '../i18n';
import { Simulation } from './simulation';

const prompt = (onAnswer: (i: number) => void) => ({
  title: 'pause.title' as StringKey,
  question: 'pause.title' as StringKey,
  answers: ['pause.resume', 'pause.quit'] as StringKey[],
  onAnswer,
});

describe('questions to the player', () => {
  it('the world stands still until the question is answered, then the answer arrives once', () => {
    const sim = new Simulation({ seed: 1, rules: [] });
    const got: number[] = [];
    expect(sim.ask(prompt((i) => got.push(i)))).toBe(true);
    const at = sim.clock.tick;
    const x = sim.player.x;
    sim.advance(30, { moveX: 1, moveZ: 0 });
    expect(sim.clock.tick).toBe(at);
    expect(sim.player.x).toBe(x);
    expect(sim.answer(2)).toBe(false);
    expect(sim.answer(-1)).toBe(false);
    expect(sim.answer(1)).toBe(true);
    expect(sim.answer(1)).toBe(false);
    expect(got).toEqual([1]);
    sim.advance(1);
    expect(sim.clock.tick).toBe(at + 1);
  });

  it('an action that asks a question hides itself until it is answered', () => {
    const sim = new Simulation({ seed: 1, rules: [] });
    const { x, z } = sim.player;
    sim.interactions.add({
      id: 'asker',
      x,
      z,
      radius: 1,
      verb: 'act.jump',
      enabled: () => true,
      act: () => {
        sim.ask(prompt(() => undefined));
      },
    });
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.focus?.id).toBe('asker');
    sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
    expect(sim.prompt).not.toBeNull();
    expect(sim.focus).toBeNull();
    sim.answer(0);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.focus?.id).toBe('asker');
  });

  it('only one question at a time', () => {
    const sim = new Simulation({ seed: 1, rules: [] });
    expect(sim.ask(prompt(() => undefined))).toBe(true);
    expect(sim.ask(prompt(() => undefined))).toBe(false);
  });
});

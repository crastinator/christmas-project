import { describe, expect, it } from 'vitest';
import { StateMachine } from './state';

describe('StateMachine', () => {
  it('starts in the menu and walks Menu -> TransitionIn -> Playing', () => {
    const sm = new StateMachine();
    const seen: string[] = [];
    sm.onChange((next, prev) => seen.push(`${prev}>${next}`));
    expect(sm.current).toBe('Menu');
    sm.go('TransitionIn');
    sm.go('Playing');
    expect(sm.current).toBe('Playing');
    expect(seen).toEqual(['Menu>TransitionIn', 'TransitionIn>Playing']);
  });

  it('rejects skipping the transition and going backwards', () => {
    const sm = new StateMachine();
    expect(sm.can('Playing')).toBe(false);
    expect(() => {
      sm.go('Playing');
    }).toThrow(/Menu -> Playing/);
    sm.go('TransitionIn');
    expect(() => {
      sm.go('Menu');
    }).toThrow();
    expect(sm.current).toBe('TransitionIn');
  });

  it('pauses and resumes only from play', () => {
    const sm = new StateMachine();
    expect(sm.can('Paused')).toBe(false);
    sm.go('TransitionIn');
    expect(sm.can('Paused')).toBe(false);
    sm.go('Playing');
    sm.go('Paused');
    expect(sm.can('Menu')).toBe(false);
    sm.go('Playing');
    expect(sm.current).toBe('Playing');
  });

  it('plays a whole globe: pause, fly out, sill, memory, back to the room', () => {
    const sm = new StateMachine();
    for (const s of [
      'TransitionIn',
      'Playing',
      'Paused',
      'Playing',
      'TransitionOut',
      'Sill',
      'Memory',
      'Menu',
    ] as const) {
      sm.go(s);
    }
    expect(sm.current).toBe('Menu');
  });

  it('leaving from the pause menu flies out straight to the room', () => {
    const sm = new StateMachine();
    sm.go('TransitionIn');
    sm.go('Playing');
    sm.go('Paused');
    sm.go('TransitionOut');
    expect(sm.can('Sill')).toBe(true);
    expect(sm.can('Memory')).toBe(false);
    sm.go('Menu');
    expect(sm.current).toBe('Menu');
  });

  it('a globe without a memory scene goes from the sill to the room', () => {
    const sm = new StateMachine();
    for (const s of ['TransitionIn', 'Playing', 'TransitionOut', 'Sill', 'Menu'] as const) {
      sm.go(s);
    }
    expect(sm.current).toBe('Menu');
  });

  it('the prologue plays before the first fly-in', () => {
    const sm = new StateMachine();
    sm.go('Prologue');
    expect(sm.can('Playing')).toBe(false);
    sm.go('TransitionIn');
    expect(sm.current).toBe('TransitionIn');
  });

  it('the story list replays the prologue or a memory and comes back to the room', () => {
    const sm = new StateMachine();
    sm.go('Prologue');
    sm.go('Menu');
    sm.go('Memory');
    sm.go('Menu');
    expect(sm.current).toBe('Menu');
  });

  it('does not notify after unsubscribing', () => {
    const sm = new StateMachine();
    let calls = 0;
    const off = sm.onChange(() => calls++);
    off();
    sm.go('TransitionIn');
    expect(calls).toBe(0);
  });
});

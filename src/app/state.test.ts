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

  it('does not notify after unsubscribing', () => {
    const sm = new StateMachine();
    let calls = 0;
    const off = sm.onChange(() => calls++);
    off();
    sm.go('TransitionIn');
    expect(calls).toBe(0);
  });
});

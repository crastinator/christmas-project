import { describe, expect, it } from 'vitest';
import { answerOfKey } from './promptDialog';

const press = (code: string, ...held: ('Control' | 'Alt' | 'Meta' | 'AltGraph')[]) =>
  answerOfKey({
    code,
    ctrlKey: held.includes('Control'),
    altKey: held.includes('Alt'),
    metaKey: held.includes('Meta'),
    getModifierState: (key) => held.some((h) => h === key),
  });

describe('answerOfKey', () => {
  it('takes the number row and the numpad, nothing else', () => {
    expect(press('Digit1')).toBe(0);
    expect(press('Numpad3')).toBe(2);
    expect(press('Digit0')).toBe(-1);
    expect(press('KeyA')).toBe(-1);
  });

  it('leaves the browser its shortcuts', () => {
    for (const held of ['Control', 'Alt', 'Meta'] as const) expect(press('Digit1', held)).toBe(-1);
  });

  it('takes a digit typed with AltGr, also where that is reported as Ctrl+Alt', () => {
    expect(press('Digit1', 'AltGraph')).toBe(0);
    expect(press('Digit2', 'Control', 'Alt', 'AltGraph')).toBe(1);
  });
});

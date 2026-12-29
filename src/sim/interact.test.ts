import { describe, expect, it } from 'vitest';
import { type Interactable, Interactions } from './interact';

const item = (id: string, x: number, more: Partial<Interactable> = {}): Interactable => ({
  id,
  x,
  z: 0,
  radius: 2,
  verb: 'act.jump',
  enabled: () => true,
  act: () => undefined,
  ...more,
});

const nearest = (...items: Interactable[]) => {
  const all = new Interactions();
  for (const it of items) all.add(it);
  return all.nearest(0, 0)?.id;
};

describe('the action in reach', () => {
  it('is the nearest one, the first added on a tie', () => {
    expect(nearest(item('far', 1.5), item('near', 1))).toBe('near');
    expect(nearest(item('first', 1), item('second', 1))).toBe('first');
    expect(nearest(item('out', 2.1))).toBeUndefined();
  });

  it('one that yields gives way to any other in reach, whichever was added first', () => {
    const shy = item('shy', 0.5, { yields: true });
    expect(nearest(shy, item('other', 1.9))).toBe('other');
    expect(nearest(item('other', 1.9), shy)).toBe('other');
  });

  it('one that yields is used when the others are off, barred or out of reach', () => {
    const shy = item('shy', 0.5, { yields: true });
    expect(nearest(shy)).toBe('shy');
    expect(nearest(item('off', 0.1, { enabled: () => false }), shy)).toBe('shy');
    expect(nearest(item('out', 2.1), shy)).toBe('shy');
    expect(nearest(shy, item('shyer', 0.4, { yields: true }))).toBe('shyer');
  });
});

import { describe, expect, it } from 'vitest';
import { KeyboardInput } from './keyboard';

function setup() {
  const target = new EventTarget();
  const kb = new KeyboardInput(target);
  const key = (type: 'keydown' | 'keyup', code: string, repeat = false) => {
    target.dispatchEvent(Object.assign(new Event(type), { code, repeat }));
  };
  return { kb, key, target };
}

describe('KeyboardInput.release', () => {
  it('ignores a key held through release, auto-repeat included, until it is pressed again', () => {
    const { kb, key } = setup();
    key('keydown', 'KeyD');
    expect(kb.axes()).toEqual({ x: 1, y: 0 });

    kb.release();
    expect(kb.axes()).toEqual({ x: 0, y: 0 });
    key('keydown', 'KeyD', true);
    expect(kb.axes()).toEqual({ x: 0, y: 0 });

    key('keyup', 'KeyD');
    key('keydown', 'KeyD');
    expect(kb.axes()).toEqual({ x: 1, y: 0 });
  });

  it('drops queued presses and held actions', () => {
    const { kb, key } = setup();
    key('keydown', 'KeyQ');
    kb.release();
    expect(kb.drain()).toEqual([]);
    expect(kb.held().size).toBe(0);
  });

  it('keys pressed after release work at once', () => {
    const { kb, key } = setup();
    kb.release();
    key('keydown', 'KeyW');
    expect(kb.axes()).toEqual({ x: 0, y: 1 });
  });
});

describe('KeyboardInput context menu', () => {
  it('forgets held keys when a context menu opens; a new press works at once', () => {
    const { kb, key, target } = setup();
    key('keydown', 'KeyD');
    target.dispatchEvent(new Event('contextmenu'));
    expect(kb.axes()).toEqual({ x: 0, y: 0 });

    key('keydown', 'KeyD');
    expect(kb.axes()).toEqual({ x: 1, y: 0 });
  });
});

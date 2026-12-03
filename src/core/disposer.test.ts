import { afterEach, describe, expect, it, vi } from 'vitest';
import { Disposer } from './disposer';
import { FixedLoop } from './loop';

describe('Disposer', () => {
  it('runs every cleanup in reverse order even if one throws, then rethrows the first error', () => {
    const d = new Disposer();
    const ran: string[] = [];
    d.add(() => ran.push('a'));
    d.add(() => {
      ran.push('b');
      throw new Error('b failed');
    });
    d.add(() => {
      ran.push('c');
      throw new Error('c failed');
    });
    expect(() => {
      d.dispose();
    }).toThrow('c failed');
    expect(ran).toEqual(['c', 'b', 'a']);
  });
});

describe('FixedLoop', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps scheduling frames after a tick throws', () => {
    const queued: ((now: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: (now: number) => void) => queued.push(fn));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.spyOn(performance, 'now').mockReturnValue(0);
    let throws = true;
    const loop = new FixedLoop(
      () => {
        if (throws) throw new Error('tick failed');
      },
      () => undefined,
    );
    loop.start();
    expect(() => queued.shift()?.(100)).toThrow('tick failed');
    expect(queued.length).toBe(1);
    throws = false;
    queued.shift()?.(120);
    expect(queued.length).toBe(1);
    loop.stop();
  });
});

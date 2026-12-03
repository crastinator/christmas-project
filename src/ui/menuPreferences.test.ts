import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readMenuVolume, writeMenuVolume } from './menuPreferences';

describe('menu volume preference', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts quiet and remembers both volume and mute', () => {
    expect(readMenuVolume()).toBe(25);
    writeMenuVolume(37);
    expect(readMenuVolume()).toBe(37);
    writeMenuVolume(0);
    expect(readMenuVolume()).toBe(0);
  });

  it('preserves the previous checkbox mute setting until a volume is chosen', () => {
    localStorage.setItem('kaledos.menu.sound', 'off');
    expect(readMenuVolume()).toBe(0);
    writeMenuVolume(14);
    expect(readMenuVolume()).toBe(14);
  });

  it.each(['', 'abc', '1e2', '-1', '101'])('ignores malformed volume %j', (stored) => {
    localStorage.setItem('kaledos.menu.volume', stored);
    expect(readMenuVolume()).toBe(25);
  });
});

import { describe, expect, it } from 'vitest';
import {
  emptySave,
  loadSave,
  parseSave,
  readPrologueSeen,
  SAVE_KEY,
  shouldPlayPrologue,
  storeSave,
  withCompleted,
  writePrologueSeen,
} from './save';

describe('save', () => {
  it('round-trips the completed globes', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    expect(loadSave(storage)).toEqual(emptySave());
    storeSave(withCompleted(emptySave(), 'forest'), storage);
    expect(store.has(SAVE_KEY)).toBe(true);
    expect(loadSave(storage).completed).toEqual(['forest']);
  });

  it('preserves a newer completion when an older tab saves', () => {
    let raw: string | null = null;
    const storage = {
      getItem: () => raw,
      setItem: (_key: string, value: string) => {
        raw = value;
      },
    };
    const stale = loadSave(storage);
    storeSave(withCompleted(withCompleted(stale, 'forest'), 'lakes'), storage);
    const saved = storeSave(withCompleted(stale, 'forest'), storage);
    expect(loadSave(storage).completed).toEqual(['forest', 'lakes']);
    expect(saved).toEqual(loadSave(storage));
  });

  it('keeps globes in play order and never twice', () => {
    const s = withCompleted(withCompleted(withCompleted(emptySave(), 'cave'), 'forest'), 'forest');
    expect(s.completed).toEqual(['forest', 'cave']);
  });

  it('ignores broken, foreign or unknown data', () => {
    expect(parseSave('{nope')).toEqual(emptySave());
    expect(parseSave('{"version":2,"completed":["forest"]}')).toEqual(emptySave());
    expect(parseSave('{"version":1,"completed":["forest","moon"]}').completed).toEqual(['forest']);
    expect(parseSave('null')).toEqual(emptySave());
  });

  it('survives storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadSave(broken)).toEqual(emptySave());
    expect(() => {
      storeSave(emptySave(), broken);
    }).not.toThrow();
  });
});

describe('prologue', () => {
  it('is remembered once seen, apart from the save', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    expect(readPrologueSeen(storage)).toBe(false);
    writePrologueSeen(storage);
    expect(readPrologueSeen(storage)).toBe(true);
    expect(store.has(SAVE_KEY)).toBe(false);
  });

  it('plays by itself only before the first globe of a game not seen yet', () => {
    expect(shouldPlayPrologue(emptySave(), false)).toBe(true);
    expect(shouldPlayPrologue(emptySave(), true)).toBe(false);
    expect(shouldPlayPrologue(withCompleted(emptySave(), 'forest'), false)).toBe(false);
  });

  it('survives storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(readPrologueSeen(broken)).toBe(false);
    expect(() => {
      writePrologueSeen(broken);
    }).not.toThrow();
  });
});

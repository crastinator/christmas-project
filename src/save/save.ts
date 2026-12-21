import type { GlobeTheme } from '../globe/defs';

export const SAVE_KEY = 'supurtytos-kaledos.save.v1';

/** What survives a reload (PLAN §3.21): which globes are done. */
export interface SaveData {
  version: 1;
  completed: GlobeTheme[];
}

const THEMES: readonly GlobeTheme[] = ['forest', 'lakes', 'bridges', 'cave'];

export function emptySave(): SaveData {
  return { version: 1, completed: [] };
}

/** Reads the save; anything missing, broken or from another version gives an empty one. */
export function parseSave(raw: string | null): SaveData {
  if (!raw) return emptySave();
  try {
    const data = JSON.parse(raw) as Partial<SaveData> | null;
    if (data?.version !== 1 || !Array.isArray(data.completed)) return emptySave();
    const completed = THEMES.filter((t) => data.completed?.includes(t));
    return { version: 1, completed };
  } catch {
    return emptySave();
  }
}

export function withCompleted(save: SaveData, theme: GlobeTheme): SaveData {
  if (save.completed.includes(theme)) return save;
  return { version: 1, completed: THEMES.filter((t) => t === theme || save.completed.includes(t)) };
}

export function loadSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): SaveData {
  try {
    return parseSave(storage?.getItem(SAVE_KEY) ?? null);
  } catch {
    return emptySave();
  }
}

/** Completions only accumulate: keep any progress written by another tab. */
export function storeSave(
  save: SaveData,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
): SaveData {
  const merged = loadSave(storage).completed.reduce(withCompleted, save);
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(merged));
  } catch {
    // Private mode or full storage: the progress still holds for this page.
  }
  return merged;
}

/**
 * Whether the prologue has played. Its own key, not part of SaveData: a save written before the
 * prologue existed stays valid, and a run with progress never plays it unasked.
 */
export const PROLOGUE_KEY = 'supurtytos-kaledos.prologue.v1';

export function readPrologueSeen(
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): boolean {
  try {
    return storage?.getItem(PROLOGUE_KEY) === 'seen';
  } catch {
    return false;
  }
}

export function writePrologueSeen(storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(PROLOGUE_KEY, 'seen');
  } catch {
    // Private mode or full storage: it is still seen for this page.
  }
}

/** The prologue plays by itself once, before the first globe of a fresh game. */
export function shouldPlayPrologue(save: SaveData, seen: boolean): boolean {
  return !seen && save.completed.length === 0;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

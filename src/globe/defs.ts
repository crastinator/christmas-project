import type { StringKey } from '../i18n';

export type GlobeTheme = 'forest' | 'lakes' | 'bridges' | 'cave';

export interface GlobeDef {
  id: GlobeTheme;
  name: StringKey;
}

/** The four places from the official story, in play order (docs/ISTORIJA.md). */
export const GLOBES: readonly GlobeDef[] = [
  { id: 'forest', name: 'globe.forest' },
  { id: 'lakes', name: 'globe.lakes' },
  { id: 'bridges', name: 'globe.bridges' },
  { id: 'cave', name: 'globe.cave' },
];

/** Globes with a world of their own; the rest stay locked on the sill (PLAN §11). */
export const PLAYABLE_GLOBES = 4;

/** A globe opens once the one before it is done; only the playable ones ever do. */
export function isUnlocked(index: number, completed: readonly GlobeTheme[]): boolean {
  if (index < 0 || index >= PLAYABLE_GLOBES) return false;
  const before = GLOBES[index - 1];
  return before === undefined || completed.includes(before.id);
}

/** „Žaisti“: the first open globe not done yet; when every one is done, the first again. */
export function nextGlobe(completed: readonly GlobeTheme[]): number {
  for (let i = 0; i < PLAYABLE_GLOBES; i++) {
    const g = GLOBES[i];
    if (g && isUnlocked(i, completed) && !completed.includes(g.id)) return i;
  }
  return 0;
}

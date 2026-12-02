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

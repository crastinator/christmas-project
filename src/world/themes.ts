import { generateBridges } from './bridges';
import { generateCave } from './cave';
import { generateWorld } from './generate';
import { generateLakes } from './lakes';
import type { WorldData, WorldTheme } from './types';

const THEMES: readonly WorldTheme[] = ['forest', 'lakes', 'bridges', 'cave'];

/** Which generator builds a globe (1-based, play order of src/globe/defs.ts). */
export function themeForGlobe(globeIndex: number): WorldTheme {
  return THEMES[globeIndex - 1] ?? 'forest';
}

export function generateFor(theme: WorldTheme, seed: number): WorldData {
  if (theme === 'lakes') return generateLakes({ seed });
  if (theme === 'bridges') return generateBridges({ seed });
  if (theme === 'cave') return generateCave({ seed });
  return generateWorld({ seed });
}

/**
 * A rule may take the stage for a scene or a puzzle. Until it leaves, every other rule is frozen
 * (its tick hooks, timers and input transforms wait, nothing piles up), no shake starts and only
 * the owner's actions can be used.
 *
 * 'scene': controls locked, the HUD steps aside for cinema bars; 'watch': controls locked;
 * 'play': the elf walks.
 */
export type StageMode = 'scene' | 'watch' | 'play';

export interface Stage {
  readonly owner: string;
  mode: StageMode;
}

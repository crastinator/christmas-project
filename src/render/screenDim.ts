/**
 * The screen never gets darker than this visibility, whatever rules stack on `view.visibility`,
 * so the elf and the HUD always stay readable.
 */
export const MIN_VISIBILITY = 0.25;

/** Opacity of the dark screen overlay for a `view.visibility` value (1 = clear). */
export function screenDim(visibility: number): number {
  if (!Number.isFinite(visibility)) return 0;
  return 1 - Math.min(1, Math.max(MIN_VISIBILITY, visibility));
}

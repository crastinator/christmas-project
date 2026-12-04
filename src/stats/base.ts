export const BASE_STATS = {
  'player.moveSpeed': 4,
  /** How clearly the player sees the globe: 1 = clear, lower = darker screen (floor in render). */
  'view.visibility': 1,
} as const satisfies Record<string, number>;

export type StatId = keyof typeof BASE_STATS;

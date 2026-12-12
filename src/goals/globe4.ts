import type { GoalDef } from './types';

/**
 * Grinčo ola: three shards (docs/ISTORIJA.md). Carrying the ember up to the big lantern teaches the
 * terraces and opens the cave; then the Kūčių table and the crooked spruce in any order.
 */
export const GLOBE4_GOALS: readonly GoalDef[] = [
  {
    id: 'lantern',
    kind: 'ember',
    title: 'goal.lantern.title',
    hint: 'goal.lantern.hint',
    compactHint: 'goal.lantern.hintCompact',
    after: [],
    cheer: { step: 10, solved: 0 },
  },
  {
    id: 'table',
    kind: 'kucios',
    title: 'goal.table.title',
    hint: 'goal.table.hint',
    compactHint: 'goal.table.hintCompact',
    after: ['lantern'],
    cheer: { step: 5, solved: 6 },
  },
  {
    id: 'spruce',
    kind: 'ornaments',
    title: 'goal.spruce.title',
    hint: 'goal.spruce.hint',
    compactHint: 'goal.spruce.hintCompact',
    after: ['lantern'],
    cheer: { step: 5, solved: 6 },
  },
];

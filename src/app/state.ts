/**
 * Game flow (PLAN §3.2): room → fly-in → play (pause) → fly-out → shards to the sky (Sill) →
 * memory scene → room. Leaving from the pause menu flies out straight back to the room; a globe
 * without a memory scene goes from the sill straight back to the room. The prologue plays before
 * the first fly-in, or from „Istorija“ and back to the room; a memory can be watched again there.
 */
export type GameState =
  'Menu' | 'Prologue' | 'TransitionIn' | 'Playing' | 'Paused' | 'TransitionOut' | 'Sill' | 'Memory';

const TRANSITIONS: Record<GameState, readonly GameState[]> = {
  Menu: ['TransitionIn', 'Prologue', 'Memory'],
  Prologue: ['TransitionIn', 'Menu'],
  TransitionIn: ['Playing'],
  Playing: ['Paused', 'TransitionOut'],
  Paused: ['Playing', 'TransitionOut'],
  TransitionOut: ['Sill', 'Menu'],
  Sill: ['Memory', 'Menu'],
  Memory: ['Menu'],
};

export class StateMachine {
  private state: GameState;
  private readonly listeners = new Set<(next: GameState, prev: GameState) => void>();

  constructor(initial: GameState = 'Menu') {
    this.state = initial;
  }

  get current(): GameState {
    return this.state;
  }

  can(next: GameState): boolean {
    return TRANSITIONS[this.state].includes(next);
  }

  /** Throws on an illegal transition, so flow bugs fail loudly in tests. */
  go(next: GameState): void {
    if (!this.can(next)) throw new Error(`Illegal state transition: ${this.state} -> ${next}`);
    const prev = this.state;
    this.state = next;
    for (const fn of this.listeners) fn(next, prev);
  }

  onChange(fn: (next: GameState, prev: GameState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

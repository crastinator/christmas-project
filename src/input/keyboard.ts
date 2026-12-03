const UP = new Set(['KeyW', 'ArrowUp']);
const DOWN = new Set(['KeyS', 'ArrowDown']);
const LEFT = new Set(['KeyA', 'ArrowLeft']);
const RIGHT = new Set(['KeyD', 'ArrowRight']);

import type { Action } from './actions';

const ACTION_KEYS: Readonly<Record<string, Action>> = {
  KeyQ: 'rotateCamLeft',
  KeyE: 'rotateCamRight',
  Escape: 'pause',
  Tab: 'toggleCurses',
};

/** Screen-space axes from the keyboard; x right, y up. */
export class KeyboardInput {
  private readonly down = new Set<string>();
  private readonly pressed: Action[] = [];

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      this.down.add(e.code);
      const action = ACTION_KEYS[e.code];
      if (action && !e.repeat) this.pressed.push(action);
    });
    target.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });
    target.addEventListener('blur', () => {
      this.down.clear();
    });
  }

  axes(): { x: number; y: number } {
    const any = (set: Set<string>): number => ([...set].some((c) => this.down.has(c)) ? 1 : 0);
    return { x: any(RIGHT) - any(LEFT), y: any(UP) - any(DOWN) };
  }

  /** Actions whose key is down right now. */
  held(): Set<Action> {
    const out = new Set<Action>();
    for (const code of this.down) {
      const action = ACTION_KEYS[code];
      if (action) out.add(action);
    }
    return out;
  }

  /** Edge-triggered actions since the last call. */
  drain(): Action[] {
    return this.pressed.splice(0);
  }
}

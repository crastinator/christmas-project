const UP = new Set(['KeyW', 'ArrowUp']);
const DOWN = new Set(['KeyS', 'ArrowDown']);
const LEFT = new Set(['KeyA', 'ArrowLeft']);
const RIGHT = new Set(['KeyD', 'ArrowRight']);

import type { Action } from './actions';

const ACTION_KEYS: Readonly<Record<string, Action>> = {
  KeyQ: 'rotateCamLeft',
  KeyE: 'rotateCamRight',
  Escape: 'cancel',
  KeyR: 'replay',
  KeyP: 'pause',
  Tab: 'toggleCurses',
};

const INTERACT = new Set(['Space', 'Enter', 'NumpadEnter']);
const CONTROLS = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A']);

/** Screen-space axes from the keyboard; x right, y up. */
export class KeyboardInput {
  private readonly down = new Set<string>();
  /** Keys that were down at release(): ignored, auto-repeat included, until they come up. */
  private readonly stale = new Set<string>();
  private readonly pressed: Action[] = [];

  constructor(target: Pick<Window, 'addEventListener'>) {
    target.addEventListener('keydown', (e) => {
      if (this.stale.has(e.code)) return;
      this.down.add(e.code);
      if (e.repeat) return;
      const action = ACTION_KEYS[e.code];
      if (action) this.pressed.push(action);
      // On a focused button or field Space / Enter belong to it (keyboard access to the HUD).
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (INTERACT.has(e.code) && !CONTROLS.has(tag)) {
        e.preventDefault();
        this.pressed.push('interact');
      }
    });
    target.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.stale.delete(e.code);
    });
    target.addEventListener('blur', () => {
      this.down.clear();
      this.stale.clear();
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
      const action = ACTION_KEYS[code] ?? (INTERACT.has(code) ? 'interact' : undefined);
      if (action) out.add(action);
    }
    return out;
  }

  /** Forgets every key and queued press; keys still held count again only after a new press. */
  release(): void {
    for (const code of this.down) this.stale.add(code);
    this.down.clear();
    this.pressed.length = 0;
  }

  /** Edge-triggered actions since the last call. */
  drain(): Action[] {
    return this.pressed.splice(0);
  }
}

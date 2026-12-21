import type { SimClock } from '../sim/clock';

/** Abstract actions; game code never reads keys or touches directly (PLAN §3.3). */
export type Action =
  | 'interact'
  | 'useTool'
  | 'ringBell'
  | 'rotateCamLeft'
  | 'rotateCamRight'
  | 'pause'
  | 'confirm'
  /** Esc: leaves a rule's stage, or pauses. */
  | 'cancel'
  | 'replay'
  | 'toggleCurses';

export interface InputFrame {
  /** World-space movement direction (x, z), length <= 1. */
  moveX: number;
  moveZ: number;
  /** Edge-triggered since the previous tick. */
  pressed?: ReadonlySet<Action>;
  held?: ReadonlySet<Action>;
  /** Camera azimuth the move was read under, so rules can tell screen left from right. */
  camAzimuth?: number;
}

export const IDLE: Readonly<InputFrame> = Object.freeze({ moveX: 0, moveZ: 0 });

/** Rules bend input (reversed controls, delay, drift) without knowing the device. */
export interface InputTransform {
  id: string;
  /** Lower runs first; ties are broken by id. */
  priority: number;
  apply(frame: InputFrame, clock: SimClock): InputFrame;
}

export class InputTransforms {
  private list: InputTransform[] = [];

  add(t: InputTransform): () => void {
    if (this.list.some((o) => o.id === t.id)) throw new Error(`Duplicate input transform: ${t.id}`);
    this.list = [...this.list, t].sort(
      (a, b) => a.priority - b.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    return () => {
      this.list = this.list.filter((o) => o !== t);
    };
  }

  apply(frame: InputFrame, clock: SimClock): InputFrame {
    // A copy, so a transform that edits its argument can't change the caller's (shared) frame.
    let f: InputFrame = { ...frame };
    const list = this.list;
    // A transform removed during this pass (its rule switched off by an earlier one) is skipped.
    for (const t of list) if (this.list.includes(t)) f = t.apply(f, clock);
    return f;
  }

  count(): number {
    return this.list.length;
  }
}

export function wasPressed(frame: InputFrame, action: Action): boolean {
  return frame.pressed?.has(action) ?? false;
}

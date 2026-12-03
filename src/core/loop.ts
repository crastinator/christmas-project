export const DT = 1 / 60;
export const MAX_STEPS_PER_FRAME = 5;
const MAX_FRAME_DT = 0.25;

export function clampFrameDt(frameDt: number): number {
  return Math.min(Math.max(frameDt, 0), MAX_FRAME_DT);
}

/** Splits a frame's elapsed time into fixed steps; drops the backlog instead of spiralling. */
export function consumeFrame(acc: number, frameDt: number): { steps: number; acc: number } {
  let a = acc + clampFrameDt(frameDt);
  let steps = 0;
  while (a >= DT && steps < MAX_STEPS_PER_FRAME) {
    a -= DT;
    steps++;
  }
  if (a >= DT) a %= DT;
  return { steps, acc: a };
}

/** The only place that reads wall-clock time. */
export class FixedLoop {
  private acc = 0;
  private last = 0;
  private handle = 0;
  private running = false;

  constructor(
    private readonly tick: () => void,
    private readonly frame: (alpha: number, frameDt: number) => void,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number): void => {
      if (!this.running) return;
      // Scheduled first: an exception in a tick or frame must not stop the game for good.
      this.handle = requestAnimationFrame(loop);
      const frameDt = clampFrameDt((now - this.last) / 1000);
      this.last = now;
      const { steps, acc } = consumeFrame(this.acc, frameDt);
      this.acc = acc;
      for (let i = 0; i < steps; i++) this.tick();
      this.frame(this.acc / DT, frameDt);
    };
    this.handle = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.handle);
  }
}

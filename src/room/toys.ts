/**
 * The menu room's toys (docs/ISTORIJA.md "Meniu kambarys", K28): what each click does and how the
 * pieces move. Plain numbers only, so it runs in Node; roomToysView.ts puts it on the model.
 * Presentation state: nothing here touches the simulation or the save, and a reload resets it.
 */

export type ToyId =
  | 'fire'
  | 'curtains'
  | 'window'
  | 'clock'
  | 'candle'
  | 'tree'
  | 'stocking1'
  | 'stocking2'
  | 'straw'
  | 'quill'
  | 'present1'
  | 'present2'
  | 'present3';

export type TreeMode = 'steady' | 'twinkle' | 'off';
export type ToyCue = 'fire-on' | 'fire-off' | 'curtains' | 'knock' | 'grinch' | 'clock';

export const TREE_MODES: readonly TreeMode[] = ['steady', 'twinkle', 'off'];

/** Knocks on the glass within this many seconds of each other count as one series. */
export const KNOCK_WINDOW = 1.5;
/** The third knock in a series makes the Grinch look in through the window. */
export const KNOCKS_FOR_EYES = 3;
/** Seconds the Grinch's eyes stay in the window. */
export const EYES_DURATION = 1.8;
/** Seconds the smoke rises after the desk candle is blown out. */
export const SMOKE_DURATION = 2.5;
/** Resting pendulum amplitude (radians) and the most a push can add up to. */
export const PENDULUM_REST = 0.09;
export const PENDULUM_MAX = 0.3;
/** Seconds per full pendulum swing (there and back). */
export const PENDULUM_PERIOD = 2;

/** Seconds a present spends in the air when it hops. */
export const HOP_DURATION = 0.5;
/** How high a present hops, metres. */
export const HOP_HEIGHT = 0.22;

/** Eases a value towards a goal at a rate (1/s); frame-rate independent. */
function approach(value: number, goal: number, rate: number, dt: number): number {
  return value + (goal - value) * (1 - Math.exp(-rate * dt));
}

/** Damped spring around 0, kicked by clicks: stockings, quill. */
export class Wobble {
  x = 0;
  v = 0;

  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}

  kick(velocity: number): void {
    this.v += velocity;
  }

  update(dt: number): void {
    // Semi-implicit Euler in small steps stays stable for any frame time.
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.v += (-this.stiffness * this.x - this.damping * this.v) * h;
      this.x += this.v * h;
    }
  }
}

/** A present on the floor that hops when clicked. */
export class Hop {
  /** Seconds since the hop started; >= HOP_DURATION when resting. */
  t = HOP_DURATION;
  hops = 0;
  private turnStart = 0;
  private turnDelta = 0;
  private motion = 0;

  start(motion: number): void {
    // A click while in the air waits for the landing; spamming must not stack hops.
    if (this.t < HOP_DURATION) return;
    this.turnStart = this.turn;
    this.t = 0;
    this.hops++;
    this.motion = motion;
    const direction = this.hops % 2 === 0 ? -1 : 1;
    this.turnDelta = direction * (Math.PI / 2) * motion;
  }

  update(dt: number): void {
    this.t = Math.min(HOP_DURATION + 0.25, this.t + dt);
  }

  /** Height above the floor, metres. */
  get height(): number {
    if (this.t >= HOP_DURATION) return 0;
    const u = this.t / HOP_DURATION;
    return HOP_HEIGHT * 4 * u * (1 - u) * this.motion;
  }

  /** Turn from the model's resting pose, radians. */
  get turn(): number {
    const u = Math.min(1, this.t / HOP_DURATION);
    return this.turnStart + this.turnDelta * (u * u * (3 - 2 * u));
  }

  /** Squash on take-off and landing: scale.y (scale.x/z get the inverse). */
  get squash(): number {
    const land = this.t - HOP_DURATION;
    if (land >= 0 && land < 0.25) {
      return 1 - 0.2 * Math.sin((land / 0.25) * Math.PI) * this.motion;
    }
    if (this.t < 0.08) return 1 - 0.15 * Math.sin((this.t / 0.08) * Math.PI) * this.motion;
    return 1;
  }
}

export class RoomToys {
  fireOn = true;
  /** 1 = burning, 0 = only embers. */
  fire = 1;
  curtainsClosed = false;
  /** 0 = curtains open, 1 = drawn. */
  curtains = 0;
  candleLit = true;
  candle = 1;
  /** Seconds of smoke left above the desk candle. */
  smoke = 0;
  tree: TreeMode = 'steady';
  /** 1 = lights on (steady or twinkling), 0 = off. */
  treeLight = 1;
  pendulumAmp = PENDULUM_REST;
  /** Extra amplitude from pushes; the swing grows into it smoothly, then it fades. */
  pendulumPush = 0;
  pendulumPhase = 0;
  /** Clock hands tremble after a push, 1 → 0. */
  handJiggle = 0;
  readonly stockings = [new Wobble(30, 2.2), new Wobble(30, 2.6)] as const;
  readonly quill = new Wobble(140, 6);
  readonly presents = [new Hop(), new Hop(), new Hop()] as const;
  strawAngle = 0;
  strawSpin = 0;
  /** A knock flash on the glass, 1 → 0. */
  knock = 0;
  knocks = 0;
  /** Seconds the Grinch's eyes stay in the window. */
  eyes = 0;
  /** Times the eyes have shown, for tests and the debug API. */
  eyesShown = 0;
  private sinceKnock = Infinity;
  /** Animation strength: 1, or less with reduced motion. */
  private motion = 1;

  setReducedMotion(on: boolean): void {
    this.motion = on ? 0.35 : 1;
  }

  /** The cue corresponds to what actually happened, not just the object that was hit. */
  press(id: ToyId): ToyCue | undefined {
    const m = this.motion;
    switch (id) {
      case 'fire':
        this.fireOn = !this.fireOn;
        return this.fireOn ? 'fire-on' : 'fire-off';
      case 'curtains':
        this.curtainsClosed = !this.curtainsClosed;
        return 'curtains';
      case 'window':
        // Drawn curtains cover the glass: a click there opens them.
        if (this.curtainsClosed) return this.openCurtains();
        this.knock = 1;
        this.knocks = this.sinceKnock <= KNOCK_WINDOW ? this.knocks + 1 : 1;
        this.sinceKnock = 0;
        if (this.knocks >= KNOCKS_FOR_EYES) {
          this.knocks = 0;
          this.eyes = EYES_DURATION;
          this.eyesShown++;
          return 'grinch';
        }
        return 'knock';
      case 'clock':
        this.pendulumPush = Math.min(PENDULUM_MAX - PENDULUM_REST, this.pendulumPush + 0.12 * m);
        this.handJiggle = 1;
        return 'clock';
      case 'candle':
        this.candleLit = !this.candleLit;
        if (!this.candleLit) this.smoke = SMOKE_DURATION;
        return;
      case 'tree':
        this.tree = TREE_MODES[(TREE_MODES.indexOf(this.tree) + 1) % TREE_MODES.length] ?? 'steady';
        return;
      case 'stocking1':
      case 'stocking2':
        this.stockings[id === 'stocking1' ? 0 : 1].kick(2.4 * m);
        return;
      case 'straw':
        this.strawSpin += 9 * m;
        return;
      case 'quill':
        this.quill.kick(3 * m);
        return;
      case 'present1':
      case 'present2':
      case 'present3':
        this.presents[Number(id.slice(-1)) - 1]?.start(m);
        return;
    }
  }

  /** A click on a covered globe opens the curtains without toggling them mid-animation. */
  openCurtains(): ToyCue | undefined {
    if (!this.curtainsClosed) return;
    this.curtainsClosed = false;
    return 'curtains';
  }

  update(dt: number): void {
    this.fire = approach(this.fire, this.fireOn ? 1 : 0, 2.5, dt);
    this.curtains = approach(this.curtains, this.curtainsClosed ? 1 : 0, 2.5, dt);
    this.candle = approach(this.candle, this.candleLit ? 1 : 0, 8, dt);
    this.treeLight = approach(this.treeLight, this.tree === 'off' ? 0 : 1, 6, dt);
    this.smoke = Math.max(0, this.smoke - dt);

    this.pendulumPhase =
      (this.pendulumPhase + (dt / PENDULUM_PERIOD) * Math.PI * 2) % (Math.PI * 2);
    // Changing the amplitude in a jump would make the pendulum twitch: ease towards it instead.
    this.pendulumPush = approach(this.pendulumPush, 0, 0.35, dt);
    this.pendulumAmp = approach(
      this.pendulumAmp,
      PENDULUM_REST * this.motion + this.pendulumPush,
      2.5,
      dt,
    );
    this.handJiggle = approach(this.handJiggle, 0, 4, dt);

    for (const s of this.stockings) s.update(dt);
    this.quill.update(dt);
    for (const p of this.presents) p.update(dt);
    this.strawSpin = approach(this.strawSpin, 0.25 * this.motion, 0.8, dt);
    this.strawAngle = (this.strawAngle + this.strawSpin * dt) % (Math.PI * 2);

    this.knock = approach(this.knock, 0, 7, dt);
    this.sinceKnock += dt;
    if (this.sinceKnock > KNOCK_WINDOW) this.knocks = 0;
    this.eyes = Math.max(0, this.eyes - dt);
  }

  /** Drawn far enough to hide the globes on the sill. */
  get curtainsDrawn(): boolean {
    return this.curtains > 0.5;
  }

  /** Pendulum angle, radians. */
  get pendulum(): number {
    return this.pendulumAmp * Math.sin(this.pendulumPhase);
  }

  /** Snapshot for tests and the debug API. */
  snapshot(): {
    fireOn: boolean;
    curtainsClosed: boolean;
    candleLit: boolean;
    tree: TreeMode;
    eyesShown: number;
    presentHops: number;
  } {
    return {
      fireOn: this.fireOn,
      curtainsClosed: this.curtainsClosed,
      candleLit: this.candleLit,
      tree: this.tree,
      eyesShown: this.eyesShown,
      presentHops: this.presents.reduce((n, p) => n + p.hops, 0),
    };
  }
}

/** Click boxes in room.glb are named Hit_<Name> or Hit_<Name>_<n>. */
const HIT_TOYS: Record<string, ToyId> = {
  Fireplace: 'fire',
  Curtain: 'curtains',
  Window: 'window',
  Clock: 'clock',
  Candle: 'candle',
  Tree: 'tree',
  Stocking_1: 'stocking1',
  Stocking_2: 'stocking2',
  Straw: 'straw',
  Quill: 'quill',
  Present_1: 'present1',
  Present_2: 'present2',
  Present_3: 'present3',
};

export function toyForHit(name: string): ToyId | null {
  if (!name.startsWith('Hit_')) return null;
  const rest = name.slice(4);
  return HIT_TOYS[rest] ?? HIT_TOYS[rest.replace(/_\d+$/, '')] ?? null;
}

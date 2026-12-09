import type { EventBus, EventKey } from '../events/bus';
import type { ToyCue } from '../room/toys';

type Vibrate = (pattern: number | number[]) => boolean;
export type VibrationSupport = 'available' | 'unsupported' | 'firefox-android' | 'no-touch';
export type VibrationResult = 'requested' | 'refused' | 'inactive' | 'disabled' | 'unsupported';

export function vibrationSupport(
  device: Pick<Navigator, 'maxTouchPoints' | 'userAgent'> & { vibrate?: Vibrate },
): VibrationSupport {
  if (device.maxTouchPoints === 0) return 'no-touch';
  // Firefox for Android can expose the API and return true without ever driving the motor.
  if (/\bAndroid\b/i.test(device.userAgent) && /\bFirefox\//i.test(device.userAgent)) {
    return 'firefox-android';
  }
  return typeof device.vibrate === 'function' ? 'available' : 'unsupported';
}

export function canRequestVibration(
  page: Pick<Document, 'hidden'>,
  device: { userActivation?: Pick<UserActivation, 'hasBeenActive'> },
): boolean {
  // Older browsers without UserActivation can still enforce their own gesture policy.
  return !page.hidden && (device.userActivation?.hasBeenActive ?? true);
}

/** Cues from the game itself, besides the room toys. */
export type GameCue =
  | 'globe'
  | 'shake'
  | 'shard'
  | 'lamp'
  | 'bell'
  | 'bellWrong'
  | 'pickup'
  | 'deliver'
  | 'reject'
  | 'solved';

/** Game events that buzz without looking at their payload. */
const EVENT_CUES: readonly (readonly [EventKey, GameCue])[] = [
  ['shake:start', 'shake'],
  ['shard:collected', 'shard'],
  ['lamp:lit', 'lamp'],
  ['present:pickup', 'pickup'],
  ['present:delivered', 'deliver'],
  ['present:rejected', 'reject'],
  ['goal:solved', 'solved'],
];

/**
 * Each action has its own short pattern (pulse, pause, pulse… in ms), so the hand tells them
 * apart: a tap for a lamp, a double tick for a right bell, a dull thud for a wrong one.
 */
const pulses: Partial<Record<ToyCue | GameCue, number | number[]>> = {
  clock: 65,
  knock: 55,
  grinch: [70, 75, 90],
  globe: 85,
  // The Grinch's shake: a long rumble that swells, eases and swells again.
  shake: [120, 60, 120, 60, 180, 80, 90, 50, 60],
  shard: 45,
  lamp: 12,
  bell: [18, 40, 18],
  bellWrong: 60,
  pickup: [10, 30, 10],
  deliver: [15, 40, 25, 40, 40],
  reject: [45, 30, 45],
  solved: [20, 50, 20, 50, 60],
};

/** Vibration is best-effort: a browser can expose the API without driving a motor. */
export class MenuVibration {
  private pulsed = false;

  constructor(
    private readonly vibrate: Vibrate | undefined,
    private enabled: boolean,
    private readonly canVibrate: () => boolean,
  ) {}

  get isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    if (!enabled) this.cancel();
    this.enabled = enabled;
  }

  /** Buzzes on a run's events; the listeners go with the run's bus. */
  listen(events: EventBus): void {
    for (const [key, cue] of EVENT_CUES) {
      events.on(key, () => {
        this.play(cue);
      });
    }
    events.on('bell:rung', (e) => {
      this.play(e.correct ? 'bell' : 'bellWrong');
    });
  }

  play(cue: ToyCue | GameCue): void {
    const pulse = pulses[cue];
    if (pulse !== undefined) this.request(pulse);
  }

  /** A long pulse that the player can judge directly; acceptance doesn't prove playback. */
  testPulse(): VibrationResult {
    return this.request(300);
  }

  cancel(): void {
    if (!this.pulsed) return;
    this.pulsed = false;
    this.send(0);
  }

  private request(pattern: number | number[]): VibrationResult {
    if (!this.vibrate) return 'unsupported';
    if (!this.enabled) return 'disabled';
    if (!this.canVibrate()) return 'inactive';
    if (!this.send(pattern)) return 'refused';
    this.pulsed = true;
    return 'requested';
  }

  private send(pattern: number | number[]): boolean {
    try {
      return this.vibrate?.(pattern) ?? false;
    } catch {
      // Restricted contexts may deny the call; sound and animation don't depend on it.
      return false;
    }
  }
}

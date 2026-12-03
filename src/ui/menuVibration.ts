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

const pulses: Partial<Record<ToyCue | 'globe', number | number[]>> = {
  clock: 65,
  knock: 55,
  grinch: [70, 75, 90],
  globe: 85,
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

  play(cue: ToyCue | 'globe'): void {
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

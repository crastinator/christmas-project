/** Fraction of the stick radius that is ignored, so a resting thumb does not walk the elf. */
export const STICK_DEAD_ZONE = 0.15;

/** Knob offset clamped to the stick radius. */
export function clampToRadius(dx: number, dy: number, radius: number): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  if (len <= radius || len === 0) return { x: dx, y: dy };
  const k = radius / len;
  return { x: dx * k, y: dy * k };
}

/**
 * Screen axes (x right, y up, length <= 1) from a drag of (dx, dy) screen pixels (y down) away
 * from where the thumb first touched. Analog: half the radius is half speed.
 */
export function stickAxes(
  dx: number,
  dy: number,
  radius: number,
  deadZone = STICK_DEAD_ZONE,
): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  const r = len / radius;
  if (r <= deadZone || len === 0) return { x: 0, y: 0 };
  const mag = Math.min(1, (r - deadZone) / (1 - deadZone));
  return { x: (dx / len) * mag, y: (-dy / len) * mag };
}

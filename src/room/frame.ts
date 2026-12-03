/** Keep in sync with the stacked layout in style.css. */
export const STACKED_ROOM_MENU = '(max-aspect-ratio: 4/5) and (max-width: 900px)';

/** Probe the nearest rings first. The caller filters which targets can accept a near-miss. */
export function nearbyTouchHit<T>(
  x: number,
  y: number,
  width: number,
  height: number,
  sample: (x: number, y: number) => T | null,
): T | null {
  if (width <= 0 || height <= 0) return null;
  for (let radius = 4; radius <= 16; radius += 4) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const nx = x + (2 * radius * Math.cos(angle)) / width;
      const ny = y + (2 * radius * Math.sin(angle)) / height;
      if (Math.abs(nx) > 1 || Math.abs(ny) > 1) continue;
      const hit = sample(nx, ny);
      if (hit !== null) return hit;
    }
  }
  return null;
}

/**
 * Camera view offset that frames the room in the space left of a right-hand inset (the menu card).
 * The aspect must match the wider virtual frame, otherwise the picture is stretched horizontally.
 */
export function insetView(
  width: number,
  height: number,
  inset: number,
): { fullWidth: number; offsetX: number; aspect: number } {
  const fullWidth = width + Math.max(0, inset);
  return { fullWidth, offsetX: fullWidth - width, aspect: fullWidth / Math.max(1, height) };
}

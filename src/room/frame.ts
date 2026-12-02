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

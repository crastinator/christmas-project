/**
 * Height of the orthographic game view. Portrait (phone) screens zoom out a little, otherwise the
 * elf would see only a thin slice of the globe to the sides.
 */
export function orthoViewHeight(base: number, aspect: number): number {
  if (!(aspect > 0) || aspect >= 1) return base;
  return base * Math.min(1.6, Math.sqrt(1 / aspect));
}

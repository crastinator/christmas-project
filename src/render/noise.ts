/** Deterministic 0..1 noise for presentation details (particle bursts, lumps), so they need no RNG. */
export function hashNoise(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

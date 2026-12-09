import { hash32 } from '../core/rng';

/** Seeded 2D value noise in [0, 1), smooth (cubic) between lattice points. */
function valueNoise(seed: number, x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const n = (a: number, b: number): number => hash32(seed, a, b) / 4294967296;
  const top = n(xi, zi) + (n(xi + 1, zi) - n(xi, zi)) * u;
  const bottom = n(xi, zi + 1) + (n(xi + 1, zi + 1) - n(xi, zi + 1)) * u;
  return top + (bottom - top) * v;
}

/** Fractal sum of value noise, normalised to [0, 1). */
export function fbm(seed: number, x: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(seed + o * 977, x * f, z * f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

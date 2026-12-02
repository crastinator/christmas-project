export interface Flake {
  x: number;
  y: number;
  z: number;
  speed: number;
}

/** Puts a flake back at the top of the glass, inside the sphere of radius `lim`. */
export function respawnFlake(f: Flake, lim: number): void {
  const maxH2 = (lim * 0.9) ** 2;
  const h2 = f.x * f.x + f.z * f.z;
  if (h2 > maxH2) {
    const s = Math.sqrt(maxH2 / h2);
    f.x *= s;
    f.z *= s;
  }
  f.y = Math.sqrt(Math.max(0, lim * lim - f.x * f.x - f.z * f.z)) * 0.95;
}

/** Flakes fall; any that leave the sphere or reach the ground start again at the top. */
export function stepFlakes(flakes: Flake[], dt: number, lim: number): void {
  for (const f of flakes) {
    f.y -= f.speed * dt;
    if (f.x * f.x + f.y * f.y + f.z * f.z > lim * lim || f.y < -lim * 0.35) respawnFlake(f, lim);
  }
}

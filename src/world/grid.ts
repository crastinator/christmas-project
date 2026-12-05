export const TileFlag = {
  Walkable: 1,
  Road: 2,
  Plaza: 4,
  Blocked: 8,
  /** Frozen pond: walkable, drawn as ice. */
  Ice: 16,
} as const;
export type TileFlag = (typeof TileFlag)[keyof typeof TileFlag];

export interface TilePos {
  x: number;
  z: number;
}

/** Square grid clipped to a circle. Tile (x, z) has its centre at world (x - radius, z - radius); 1 tile = 1 m. */
export class TileGrid {
  readonly size: number;
  readonly flags: Uint8Array;
  private inside: readonly number[] | null = null;

  constructor(readonly radius: number) {
    this.size = radius * 2 + 1;
    this.flags = new Uint8Array(this.size * this.size);
  }

  idx(x: number, z: number): number {
    return z * this.size + x;
  }

  pos(idx: number): TilePos {
    return { x: idx % this.size, z: Math.floor(idx / this.size) };
  }

  inGlobe(x: number, z: number): boolean {
    if (x < 0 || z < 0 || x >= this.size || z >= this.size) return false;
    const dx = x - this.radius;
    const dz = z - this.radius;
    return dx * dx + dz * dz <= this.radius * this.radius;
  }

  worldToTile(wx: number, wz: number): TilePos | null {
    const x = Math.floor(wx + this.radius + 0.5);
    const z = Math.floor(wz + this.radius + 0.5);
    return this.inGlobe(x, z) ? { x, z } : null;
  }

  worldToIndex(wx: number, wz: number): number {
    const t = this.worldToTile(wx, wz);
    return t ? this.idx(t.x, t.z) : -1;
  }

  tileCenter(x: number, z: number): { x: number; z: number } {
    return { x: x - this.radius, z: z - this.radius };
  }

  has(idx: number, flag: TileFlag): boolean {
    return ((this.flags[idx] ?? 0) & flag) !== 0;
  }

  setFlag(idx: number, flag: TileFlag, on: boolean): void {
    const cur = this.flags[idx] ?? 0;
    this.flags[idx] = on ? cur | flag : cur & ~flag;
  }

  /** Tiles inside the globe in row order; the shape never changes, so the list is built once. */
  indices(pred?: (idx: number) => boolean): readonly number[] {
    if (!this.inside) {
      const out: number[] = [];
      for (let z = 0; z < this.size; z++) {
        for (let x = 0; x < this.size; x++) if (this.inGlobe(x, z)) out.push(this.idx(x, z));
      }
      this.inside = out;
    }
    return pred ? this.inside.filter(pred) : this.inside;
  }
}

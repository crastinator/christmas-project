import type { TileGrid } from '../world/grid';

export type ZoneShape =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'rect'; x: number; z: number; hw: number; hd: number }
  | { kind: 'tiles'; tiles: readonly number[] };

export interface Zone {
  readonly id: string;
  readonly tags: readonly string[];
  readonly shape: ZoneShape;
  readonly source: string;
}

export interface ZoneSpec {
  id?: string;
  tags: readonly string[];
  shape: ZoneShape;
  source: string;
}

export interface ZoneQuery {
  at(x: number, z: number, tag?: string): Zone[];
  any(x: number, z: number, tag: string): boolean;
}

interface Entry {
  zone: Zone;
  tiles: ReadonlySet<number> | null;
}

/** Gameplay areas, kept outside physics. Positions are world x/z (foot point). */
export class ZoneSystem implements ZoneQuery {
  private readonly entries = new Map<string, Entry>();
  private counter = 0;
  /** Bumped on every add/remove so views can rebuild lazily. */
  version = 0;

  constructor(private readonly grid: TileGrid) {}

  add(spec: ZoneSpec): Zone {
    const id = spec.id ?? `${spec.source}:${++this.counter}`;
    if (this.entries.has(id)) throw new Error(`Duplicate zone id: ${id}`);
    const zone: Zone = { id, tags: spec.tags, shape: spec.shape, source: spec.source };
    const tiles = spec.shape.kind === 'tiles' ? new Set(spec.shape.tiles) : null;
    this.entries.set(id, { zone, tiles });
    this.version++;
    return zone;
  }

  /** Moves a circle or rect zone to a new middle (a drifting cloud); tile zones cannot move. */
  move(id: string, x: number, z: number): void {
    const e = this.entries.get(id);
    if (!e) throw new Error(`Unknown zone: ${id}`);
    const s = e.zone.shape;
    if (s.kind === 'tiles') throw new Error(`Tile zone ${id} cannot move`);
    if (s.x === x && s.z === z) return;
    e.zone = { ...e.zone, shape: { ...s, x, z } };
    this.version++;
  }

  remove(id: string): boolean {
    const ok = this.entries.delete(id);
    if (ok) this.version++;
    return ok;
  }

  removeWhere(pred: (z: Zone) => boolean): number {
    let n = 0;
    for (const [id, e] of this.entries) {
      if (pred(e.zone)) {
        this.entries.delete(id);
        n++;
      }
    }
    if (n > 0) this.version++;
    return n;
  }

  all(tag?: string): Zone[] {
    const out: Zone[] = [];
    for (const e of this.entries.values()) {
      if (!tag || e.zone.tags.includes(tag)) out.push(e.zone);
    }
    return out;
  }

  at(x: number, z: number, tag?: string): Zone[] {
    const out: Zone[] = [];
    const tile = this.grid.worldToIndex(x, z);
    for (const e of this.entries.values()) {
      if (tag && !e.zone.tags.includes(tag)) continue;
      if (this.contains(e, x, z, tile)) out.push(e.zone);
    }
    return out;
  }

  any(x: number, z: number, tag: string): boolean {
    const tile = this.grid.worldToIndex(x, z);
    for (const e of this.entries.values()) {
      if (e.zone.tags.includes(tag) && this.contains(e, x, z, tile)) return true;
    }
    return false;
  }

  private contains(e: Entry, x: number, z: number, tile: number): boolean {
    const s = e.zone.shape;
    switch (s.kind) {
      case 'circle':
        return (x - s.x) ** 2 + (z - s.z) ** 2 <= s.r * s.r;
      case 'rect':
        return Math.abs(x - s.x) <= s.hw && Math.abs(z - s.z) <= s.hd;
      case 'tiles':
        return tile >= 0 && (e.tiles?.has(tile) ?? false);
    }
  }
}

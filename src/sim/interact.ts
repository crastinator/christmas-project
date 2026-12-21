import type { StringKey } from '../i18n';

/** Something the elf can use with the interact action (Space / Enter or the touch button). */
export interface Interactable {
  id: string;
  x: number;
  z: number;
  /** How close the elf has to stand, metres. */
  radius: number;
  /** Verb on the prompt and the touch button, e.g. „Uždegti“. */
  verb: StringKey;
  /** A glyph after the verb, when several things share it (which spruce „Paliesti“ means). */
  icon?: string;
  /** Whether the view should float a navigation marker over this action. */
  marker?: boolean;
  enabled(): boolean;
  act(): void;
}

export class Interactions {
  private readonly items = new Map<string, Interactable>();

  add(item: Interactable): () => void {
    if (this.items.has(item.id)) throw new Error(`Duplicate interactable: ${item.id}`);
    this.items.set(item.id, item);
    return () => this.items.delete(item.id);
  }

  all(): IterableIterator<Interactable> {
    return this.items.values();
  }

  get(id: string): Interactable | undefined {
    return this.items.get(id);
  }

  /** The nearest enabled interactable in reach; ties go to the one added first. */
  nearest(x: number, z: number, inReach?: (item: Interactable) => boolean): Interactable | null {
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of this.items.values()) {
      const d = Math.hypot(it.x - x, it.z - z);
      if (d <= it.radius && d < bestD && it.enabled() && (!inReach || inReach(it))) {
        best = it;
        bestD = d;
      }
    }
    return best;
  }
}

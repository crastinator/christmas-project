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
  /** Marked even while it cannot be used, e.g. only because the elf's hands are full. */
  wanted?(): boolean;
  /**
   * Metres around it where nothing else can be used while this is enabled: a guard stands in front
   * of a door.
   */
  bars?: number;
  /** Always at hand (putting down what he carries), so it does not take the place of a hint. */
  passive?: boolean;
  /** Gives way to any other action in reach: it comes to the elf, he did not walk up to it. */
  yields?: boolean;
  enabled(): boolean;
  act(): void;
}

/** Whether the view floats a navigation marker over the action now. */
export function isMarked(item: Interactable): boolean {
  return item.marker !== false && (item.wanted?.() ?? item.enabled());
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

  /**
   * The nearest enabled interactable in reach, one that yields only when there is no other; ties go
   * to the one added first.
   */
  nearest(x: number, z: number, inReach?: (item: Interactable) => boolean): Interactable | null {
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of this.items.values()) {
      const d = Math.hypot(it.x - x, it.z - z);
      if (d > it.radius) continue;
      const wins = !!it.yields === !!best?.yields ? d < bestD : !best || !it.yields;
      if (!wins || !it.enabled() || this.barred(it)) continue;
      if (inReach && !inReach(it)) continue;
      best = it;
      bestD = d;
    }
    return best;
  }

  private barred(item: Interactable): boolean {
    for (const by of this.items.values()) {
      if (by.bars === undefined || by === item) continue;
      if (Math.hypot(by.x - item.x, by.z - item.z) <= by.bars && by.enabled()) return true;
    }
    return false;
  }
}

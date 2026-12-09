import { PLAYER_ID, type Simulation } from '../../sim/simulation';
import type { ShakeEventDef } from '../shake';

/** Seconds the elf lies in the snow after a tumble before he can walk again. */
export const TUMBLE_TIME = 1.2;

/** Presents still on the ground roll off to other reachable spots in the forest. */
const presentsTumble: ShakeEventDef = {
  id: 'presents-tumble',
  weight: (sim) => {
    const d = sim.goals?.runtime('deliver');
    if (!d || !sim.goals?.isActive('presents')) return 0;
    return d.state.presents.some((p) => p.state === 'ground') ? 3 : 0;
  },
  apply: (sim, rng) => {
    const d = sim.goals?.runtime('deliver');
    const spots = sim.world.sites?.presentSpots ?? [];
    if (!d || spots.length === 0) return;
    const taken = new Set<number>();
    d.state.presents.forEach((p, i) => {
      if (p.state !== 'ground') return;
      const free = spots
        .map((s, k) => ({ s, k }))
        .filter(({ s, k }) => !taken.has(k) && Math.hypot(s.x - p.x, s.z - p.z) > 1);
      if (free.length === 0) return;
      const { s, k } = rng.pick(free);
      taken.add(k);
      d.movePresent(i, s.x, s.z);
    });
  },
};

/** The elf loses grip: the carried present drops at his feet. */
const dropPresent: ShakeEventDef = {
  id: 'drop-present',
  weight: (sim) => (sim.goals?.runtime('deliver')?.carried() != null ? 4 : 0),
  apply: (sim) => {
    sim.goals?.runtime('deliver')?.dropCarried(sim.player.x, sim.player.z);
  },
};

/** Two bells trade posts and the tune starts over; the stone still tells the order. */
const bellsSwap: ShakeEventDef = {
  id: 'bells-swap',
  weight: (sim) => {
    const q = sim.goals?.runtime('sequence');
    return q && sim.goals?.isActive('bells') && !q.state.awake ? 3 : 0;
  },
  apply: (sim, rng) => {
    const q = sim.goals?.runtime('sequence');
    if (!q) return;
    const n = q.state.sizeAtPost.length;
    const a = rng.int(0, n - 1);
    const b = (a + rng.int(1, n - 1)) % n;
    q.swap(a, b);
  },
};

/** The ice blocks not yet broken slide to other spots on their lakes (cracks stay). */
const blocksSlide: ShakeEventDef = {
  id: 'blocks-slide',
  weight: (sim) => {
    const b = sim.goals?.runtime('break');
    return b && sim.goals?.isActive('blocks') && b.state.blocks.some((x) => !x.broken) ? 3 : 0;
  },
  apply: (sim, rng) => {
    sim.goals?.runtime('break')?.slide(
      (spots) => rng.pick(spots),
      (p) => sim.zones.any(p.x, p.z, 'slow-movement'),
    );
  },
};

/** The last line of the star pattern melts: one point back. */
const starMelt: ShakeEventDef = {
  id: 'star-melt',
  weight: (sim) => {
    const p = sim.goals?.runtime('pattern');
    if (!p || !sim.goals?.isActive('star')) return 0;
    return p.state.touched >= 2 && p.state.touched < p.state.order.length ? 3 : 0;
  },
  apply: (sim) => {
    sim.goals?.runtime('pattern')?.melt();
  },
};

/** A strong gust blows the letter to the far end of the lake. */
const letterAway: ShakeEventDef = {
  id: 'letter-away',
  weight: (sim) => {
    const l = sim.goals?.runtime('letter');
    return l && sim.goals?.isActive('letter') && !l.state.caught ? 3 : 0;
  },
  apply: (sim) => {
    sim.goals?.runtime('letter')?.blowAway();
  },
};

/** A bridge span the elf has not crossed yet falls into the abyss; it freezes back in 6 s. */
const spanCollapse: ShakeEventDef = {
  id: 'span-collapse',
  weight: (sim) => (collapsible(sim).length > 0 ? 3 : 0),
  apply: (sim, rng) => {
    const spans = collapsible(sim);
    if (spans.length > 0) sim.fragile.collapse(rng.pick(spans));
  },
};

/** Bridges (not the one being mended) the elf has never stood on and that are whole now. */
function collapsible(sim: Simulation): number[][] {
  const s = sim.world.bridges;
  if (!s) return [];
  const here = sim.world.grid.worldToIndex(sim.player.x, sim.player.z);
  return s.bridges
    .slice(1)
    .map((b) => b.tiles)
    .filter(
      (tiles) =>
        !tiles.some((i) => i === here || sim.visited.has(i) || sim.fragile.stage(i) !== null),
    );
}

/** The last plank laid slides off the unfinished bridge and is back on the camp. */
const plankSlide: ShakeEventDef = {
  id: 'plank-slide',
  weight: (sim) => {
    const r = sim.goals?.runtime('repair');
    const gaps = sim.world.bridges?.gaps ?? [];
    if (!r || !sim.goals?.isActive('bridge')) return 0;
    const n = r.state.laid;
    if (n === 0 || n >= gaps.length) return 0;
    // Never from under the elf's feet.
    const last = gaps[n - 1] ?? -1;
    const p = sim.player;
    const near = sim.world.grid.worldToIndex(p.x, p.z) === last;
    return near ? 0 : 4;
  },
  apply: (sim) => {
    sim.goals?.runtime('repair')?.slideOff();
  },
};

/** A gust carries the letter on the far pillar to another one. */
const farLetterAway: ShakeEventDef = {
  id: 'far-letter-away',
  weight: (sim) => {
    const l = sim.goals?.runtime('farLetter');
    return l && sim.goals?.isActive('letter') && l.canBlowAway() ? 3 : 0;
  },
  apply: (sim, rng) => {
    sim.goals?.runtime('farLetter')?.blowAway(rng);
  },
};

/** The elf is knocked off his feet: he slides along the tilt and lies stunned for a moment. */
const elfTumble: ShakeEventDef = {
  id: 'elf-tumble',
  weight: () => 1,
  apply: (sim, _rng, dir) => {
    const v = sim.stats.get('shake.tumbleSpeed', PLAYER_ID);
    sim.knockback(dir.x * v, dir.z * v);
    sim.stun(TUMBLE_TIME);
    sim.events.emit('player:tumble', { dirX: dir.x, dirZ: dir.z, time: TUMBLE_TIME });
  },
};

export const GENERAL_EVENTS: readonly ShakeEventDef[] = [
  presentsTumble,
  dropPresent,
  bellsSwap,
  blocksSlide,
  starMelt,
  letterAway,
  spanCollapse,
  plankSlide,
  farLetterAway,
  elfTumble,
];

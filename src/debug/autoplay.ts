import type { Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';

/**
 * Plays the goals through the simulation API, for unit tests, the e2e playthrough and testers
 * (`?debug=1`). Moves by teleport, so it checks the rules of the goals, not the paths.
 */
export function useAt(sim: Simulation, id: string): boolean {
  waitForShake(sim);
  const it = sim.interactions.get(id);
  if (!it?.enabled()) return false;
  sim.teleport(it.x, it.z);
  sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
  return true;
}

/** Lets a running shake finish: the controls are locked and the elf tumbles meanwhile. */
export function waitForShake(sim: Simulation): void {
  for (let i = 0; i < 900 && sim.shake.phase !== 'idle'; i++) sim.tick({ moveX: 0, moveZ: 0 });
}

/** Walks the elf onto every landed shard (they need a moment to land). */
export function collectShards(sim: Simulation): void {
  const goals = sim.goals;
  if (!goals) return;
  for (let i = 0; i < 200 && goals.shards.some((s) => s.state !== 'collected'); i++) {
    const s = goals.shards.find((x) => x.state === 'waiting');
    if (s) sim.teleport(s.x, s.z);
    sim.tick({ moveX: 0, moveZ: 0 });
  }
}

/** Solves one goal by id the right way, then picks up its shard. */
export function solveGoal(sim: Simulation, goalId: string): void {
  const goals = sim.goals;
  const entry = goals?.get(goalId);
  if (!goals || entry?.status !== 'active') return;
  useAt(sim, 'trukdis-16/gift:put');
  const st = entry.runtime.state;
  if (st.kind === 'light') {
    st.lit.forEach((_, i) => useAt(sim, `${goalId}/lamp:${i}`));
  } else if (st.kind === 'deliver') {
    st.presents.forEach((p, i) => {
      if (p.state === 'delivered') return;
      if (p.state === 'ground') useAt(sim, `${goalId}/present:${i}`);
      const house = st.houseColors.indexOf(p.color);
      useAt(sim, `${goalId}/house:${house}`);
    });
  } else if (st.kind === 'break') {
    st.blocks.forEach((_, i) => breakBlock(sim, i));
  } else if (st.kind === 'pattern') {
    while (st.touched < st.order.length) {
      waitForShake(sim);
      const before = st.touched;
      const p = st.points[st.order[st.touched] ?? 0];
      if (!p) break;
      // Step off first: a point counts only when the elf arrives on it.
      sim.teleport(p.x + 1.2, p.z);
      sim.tick(IDLE);
      sim.teleport(p.x, p.z);
      sim.tick(IDLE);
      if (st.touched === before) break;
    }
  } else if (st.kind === 'letter') {
    for (let i = 0; i < 5 && !st.caught; i++) {
      waitForShake(sim);
      sim.teleport(st.x, st.z);
      sim.tick(IDLE);
    }
  } else if (st.kind === 'repair') {
    // One plank at a time from the camp to the end of the bridge; a shake may slide one back.
    for (let i = 0; i < 12 && st.laid < st.planks.length; i++) {
      if (!st.planks.some((p) => p.state === 'carried')) {
        const k = st.planks.findIndex((p) => p.state === 'ground');
        if (k < 0 || !useAt(sim, `${goalId}/plank:${k}`)) continue;
      }
      useAt(sim, `${goalId}/gap`);
    }
  } else if (st.kind === 'beacons') {
    st.beacons.forEach((b, i) => {
      if (!b.lit) useAt(sim, `${goalId}/beacon:${i}`);
    });
  } else if (st.kind === 'farLetter') {
    for (let i = 0; i < 5 && !st.taken; i++) {
      waitForShake(sim);
      // A gust may be carrying it: let it land first.
      for (let t = 0; t < 120 && st.flight; t++) sim.tick(IDLE);
      sim.teleport(st.x, st.z);
      sim.tick(IDLE);
    }
  } else if (st.kind === 'ember') {
    // From the campfire to the lantern; a shake may douse it on the way: carry a new one.
    for (let i = 0; i < 6 && st.ember !== 'lit'; i++) {
      if (st.ember === 'fire' && !useAt(sim, `${goalId}/ember`)) continue;
      useAt(sim, `${goalId}/lantern`);
    }
  } else if (st.kind === 'kucios' || st.kind === 'ornaments') {
    // One at a time to the table or the spruce; a shake may knock one back off it.
    const things = st.kind === 'kucios' ? st.items : st.straws;
    const name = st.kind === 'kucios' ? 'item' : 'straw';
    const target = st.kind === 'kucios' ? 'table' : 'spruce';
    putDownOthers(sim, goalId);
    for (let i = 0; i < 16 && st.placed < things.length; i++) {
      if (!things.some((t) => t.state === 'carried')) {
        const k = things.findIndex((t) => t.state === 'ground');
        if (k < 0 || !useAt(sim, `${goalId}/${name}:${k}`)) continue;
      }
      useAt(sim, `${goalId}/${target}`);
    }
  } else {
    useAt(sim, `${goalId}/stone`);
    for (let k = st.step; k < st.order.length; k++) {
      const post = st.sizeAtPost.indexOf(st.order[k] ?? -1);
      useAt(sim, `${goalId}/bell:${post}`);
    }
  }
  collectShards(sim);
}

const IDLE = { moveX: 0, moveZ: 0 };

/** The elf has one pair of hands: a thing carried for another cave goal goes to its place first. */
function putDownOthers(sim: Simulation, goalId: string): void {
  for (const e of sim.goals?.entries ?? []) {
    if (e.def.id === goalId || e.runtime.carried?.() == null) continue;
    const st = e.runtime.state;
    if (st.kind === 'kucios') useAt(sim, `${e.def.id}/table`);
    if (st.kind === 'ornaments') useAt(sim, `${e.def.id}/spruce`);
  }
}

/**
 * Breaks an ice block the honest way: from a run-up spot the elf slides straight into it, so
 * the physics of the ice decide. Tries the directions around the block until one works.
 */
export function breakBlock(sim: Simulation, index: number): boolean {
  const b = sim.goals?.runtime('break')?.state.blocks[index];
  if (!b) return false;
  // A getter: the bump handler breaks the block while the loop below runs.
  const broken = (): boolean => b.broken;
  const grid = sim.world.grid;
  for (let k = 0; k < 16 && !broken(); k++) {
    waitForShake(sim);
    const a = (k / 16) * Math.PI * 2;
    const sx = b.x + Math.cos(a) * 2.8;
    const sz = b.z + Math.sin(a) * 2.8;
    const tile = grid.worldToIndex(sx, sz);
    if (tile < 0 || !grid.has(tile, TileFlag.Walkable)) continue;
    sim.teleport(sx, sz);
    for (let t = 0; t < 150 && !broken() && sim.shake.phase === 'idle'; t++) {
      const dx = b.x - sim.player.x;
      const dz = b.z - sim.player.z;
      const d = Math.hypot(dx, dz) || 1;
      sim.tick({ moveX: dx / d, moveZ: dz / d });
    }
  }
  // The goal's own events (and the shard) are delivered on the next tick.
  sim.tick(IDLE);
  return broken();
}

/** Every goal in unlock order: the globe ends complete. */
export function solveAll(sim: Simulation): void {
  const goals = sim.goals;
  if (!goals) return;
  for (const item of sim.interactions.all()) {
    if (item.id.startsWith('trukdis-05/key:')) useAt(sim, item.id);
  }
  for (let round = 0; round < goals.entries.length && !goals.complete; round++) {
    for (const e of goals.entries) solveGoal(sim, e.def.id);
  }
}

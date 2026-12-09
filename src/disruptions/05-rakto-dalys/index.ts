import type { RuleDef } from '../../rules/rule';
import { claimOf } from '../claimed';
import { KEY_PARTS, KEY_REACH, layOutGate, UNLOCK_REACH, UNLOCK_TIME } from './logic';
import { showGate, type GateState } from './view';

const raktoDalys: RuleDef = {
  id: 'trukdis-05',
  kind: 'disruption',
  day: 5,
  released: '2026-12-06',
  name: 'rules.trukdis05.name',
  description: 'rules.trukdis05.description',
  task: 'rules.trukdis05.task',
  activation: { fromGlobe: 3 },
  setup(ctx) {
    const layout = layOutGate(ctx.world, ctx.rng, ctx.player, (i) =>
      claimOf(ctx.world, ctx.zones, i, true),
    );
    if (!layout) return;
    const { x, z, r, dirX, dirZ } = layout.gate;
    const open = ctx.addObstacle({ x, z, r });
    const state: GateState = { held: new Set(), taken: new Map(), unlockedAt: null, side: 1 };
    layout.parts.forEach((p, i) => {
      // Claim the part's tile, so a curse set up later keeps its signs and drifts off it.
      ctx.zones.add({
        tags: ['key-part'],
        shape: { kind: 'tiles', tiles: [ctx.world.grid.worldToIndex(p.x, p.z)] },
      });
      ctx.interact({
        ...p,
        id: `key:${i}`,
        verb: 'act.pickup',
        radius: KEY_REACH,
        marker: false,
        enabled: () => !state.held.has(i),
        act: () => {
          state.held.add(i);
          state.taken.set(i, ctx.clock.time);
          ctx.events.emit('key:part', { index: i, n: state.held.size, total: KEY_PARTS });
        },
      });
    });
    // The whole key does nothing from afar: the elf walks to the gate and turns it in the lock.
    ctx.interact({
      ...layout.unlock,
      id: 'gate',
      verb: 'act.unlock',
      radius: UNLOCK_REACH,
      enabled: () => state.held.size === KEY_PARTS && state.unlockedAt === null,
      act: () => {
        state.unlockedAt = ctx.clock.time;
        // The leaves swing away from the elf: +1 when he stands on the gate's -dir side.
        state.side = (ctx.player.x - x) * dirX + (ctx.player.z - z) * dirZ <= 0 ? 1 : -1;
        ctx.events.emit('gate:unlocked', { x, z });
        ctx.scheduler.after(UNLOCK_TIME, open);
      },
    });
    if (ctx.view) {
      const src = {
        world: ctx.world,
        player: ctx.player,
        clock: ctx.clock,
        inDrift: (x: number, z: number) => ctx.zones.any(x, z, 'drift'),
      };
      showGate(ctx.view, src, layout, state);
    }
  },
};

export default raktoDalys;

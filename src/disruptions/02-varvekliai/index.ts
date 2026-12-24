import type { RuleDef } from '../../rules/rule';
import { PLAYER_ID } from '../../sim/simulation';
import { STUN_TICKS, TRIGGER_RADIUS, placeIcicles, stepIcicles } from './logic';
import { setupIcicleView } from './view';

export const ICICLE_TAG = 'icicle';
/** How long the HUD keeps showing the hit after the stun started. */
const HIT_NOTICE_TICKS = 60;

const varvekliai: RuleDef = {
  id: 'trukdis-02',
  kind: 'disruption',
  day: 2,
  released: '2026-12-03',
  name: 'rules.trukdis02.name',
  description: 'rules.trukdis02.description',
  task: 'rules.trukdis02.task',
  activation: { globes: [4] },
  setup(ctx) {
    const icicles = placeIcicles(ctx.world, ctx.rng);
    const byZone = new Map<string, number>();
    for (const c of icicles) {
      const zone = ctx.zones.add({
        tags: [ICICLE_TAG],
        shape: { kind: 'circle', x: c.x, z: c.z, r: TRIGGER_RADIUS },
      });
      byZone.set(zone.id, c.id);
    }

    let stunTicks = 0;
    let lastHit = -Infinity;
    const triggered = new Set<number>();
    ctx.onTick(() => {
      if (stunTicks > 0) stunTicks--;
      triggered.clear();
      for (const z of ctx.zones.at(ctx.player.x, ctx.player.z, ICICLE_TAG)) {
        const id = byZone.get(z.id);
        if (id !== undefined) triggered.add(id);
      }
      const hit = stepIcicles(icicles, triggered, ctx.player.x, ctx.player.z, ctx.player.y);
      if (hit && !ctx.player.airborne) {
        stunTicks = STUN_TICKS;
        lastHit = ctx.clock.tick;
        ctx.knockback(hit.vx, hit.vz);
      }
    }, 'post');

    ctx.stats.addModifier({
      id: 'trukdis-02:stun',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: ({ entity }) => (entity === PLAYER_ID && stunTicks > 0 ? 0 : 1),
    });

    if (ctx.view) {
      setupIcicleView(
        ctx.view,
        icicles,
        {
          clock: ctx.clock,
          hitNotice: () => ctx.clock.tick - lastHit < HIT_NOTICE_TICKS,
        },
        (fn) => {
          ctx.own(fn);
        },
      );
    }
  },
};

export default varvekliai;

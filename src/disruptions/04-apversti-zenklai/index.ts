import { isoAzimuth, mirrorScreenX } from '../../input/iso';
import type { RuleDef } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { claimOf } from '../claimed';
import { SignSwap, placeSigns } from './logic';
import { setupSignView } from './view';

const SIGN_TAG = 'reversed-sign';

const apverstiZenklai: RuleDef = {
  id: 'trukdis-04',
  kind: 'disruption',
  day: 4,
  released: '2026-12-05',
  name: 'rules.trukdis04.name',
  description: 'rules.trukdis04.description',
  task: 'rules.trukdis04.task',
  activation: { globes: [1, 2, 3, 4] },
  setup(ctx) {
    const signs = placeSigns(ctx.world, ctx.rng, undefined, (i) =>
      claimOf(ctx.world, ctx.zones, i),
    );
    const zoneSign = new Map<string, number>();
    signs.forEach((s, i) => {
      const zone = ctx.zones.add({ tags: [SIGN_TAG], shape: { kind: 'tiles', tiles: [s.tile] } });
      zoneSign.set(zone.id, i);
    });

    const swap = new SignSwap();
    ctx.onTick(() => {
      const zone = ctx.zones.at(ctx.player.x, ctx.player.z, SIGN_TAG)[0];
      swap.step(zone ? (zoneSign.get(zone.id) ?? -1) : -1);
    }, 'post');

    ctx.input.addTransform({
      id: 'trukdis-04:swap',
      priority: 100,
      apply(frame) {
        if (!swap.reversed) return frame;
        const m = mirrorScreenX(frame.moveX, frame.moveZ, frame.camAzimuth ?? isoAzimuth(0));
        return { ...frame, moveX: m.x, moveZ: m.z };
      },
    });

    if (ctx.view) {
      setupSignView(
        ctx.view,
        signs,
        swap,
        ctx.clock,
        (cleanup) => {
          ctx.own(cleanup);
        },
        (x, z) => heightAt(ctx.world, x, z),
      );
    }
  },
};

export default apverstiZenklai;

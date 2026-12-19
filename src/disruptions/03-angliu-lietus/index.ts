import type { RuleDef } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { CoalRain, DARK_DEPTH } from './logic';
import { setupCoalView } from './view';

const angliuLietus: RuleDef = {
  id: 'trukdis-03',
  kind: 'disruption',
  day: 3,
  released: '2026-12-04',
  name: 'rules.trukdis03.name',
  description: 'rules.trukdis03.description',
  task: 'rules.trukdis03.task',
  activation: { globes: [1, 2, 3, 4] },
  setup(ctx) {
    const rain = new CoalRain(ctx.world, ctx.rng);
    ctx.onTick(() => {
      rain.step(ctx.player.x, ctx.player.z, ctx.clock.tick);
    }, 'post');
    ctx.events.on('globe:complete', () => {
      rain.calm();
    });

    ctx.stats.addModifier({
      id: 'trukdis-03:smoke',
      stat: 'view.visibility',
      phase: 'mul',
      op: 'mul',
      value: () => 1 - DARK_DEPTH * rain.level,
    });

    if (ctx.view) {
      setupCoalView(
        ctx.view,
        rain,
        ctx.clock,
        (cleanup) => {
          ctx.own(cleanup);
        },
        (x, z) => heightAt(ctx.world, x, z),
      );
    }
  },
};

export default angliuLietus;

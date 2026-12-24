import type { RuleDef } from '../../rules/rule';
import { Avalanche } from './logic';
import { setupAvalancheView } from './view';

const lavina: RuleDef = {
  id: 'trukdis-17',
  kind: 'disruption',
  day: 17,
  released: '2026-12-18',
  name: 'rules.trukdis17.name',
  description: 'rules.trukdis17.description',
  task: 'rules.trukdis17.task',
  activation: { globes: [4] },
  setup(ctx) {
    const avalanche = new Avalanche(ctx.world, ctx.rng.fork('avalanche'));
    let hitAt = -Infinity;
    const shatter = setupAvalancheView(ctx, avalanche, () => hitAt);
    ctx.onTick(() => {
      const step = avalanche.step(ctx.player, ctx.world.obstacles);
      for (const b of step.shattered) shatter(b);
      if (step.hit) {
        hitAt = ctx.clock.tick;
        ctx.knockback(step.hit.vx, step.hit.vz);
        ctx.hurt();
      }
    }, 'post');
    ctx.events.on('globe:complete', () => {
      for (const b of avalanche.calm()) shatter(b);
    });
  },
};

export default lavina;

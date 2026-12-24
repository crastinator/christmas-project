import type { RuleDef } from '../../rules/rule';
import { PLAYER_ID } from '../../sim/simulation';
import { BOOTLESS, Dog } from './logic';
import { setupDogView } from './view';

const grincoSuo: RuleDef = {
  id: 'trukdis-18',
  kind: 'disruption',
  day: 18,
  released: '2026-12-19',
  name: 'rules.trukdis18.name',
  description: 'rules.trukdis18.description',
  task: 'rules.trukdis18.task',
  activation: { globes: [1] },
  setup(ctx) {
    const dog = new Dog(ctx.world, ctx.rng.fork('dog'));
    let last = ctx.clock.tick;
    ctx.onTick(() => {
      // Another rule had the stage: the time the elf stood in its scene is not his.
      if (ctx.clock.tick > last + 1) dog.resume();
      last = ctx.clock.tick;
      dog.step(ctx.player, ctx.world.obstacles);
    }, 'post');
    ctx.events.on('globe:complete', () => {
      dog.calm();
    });

    ctx.stats.addModifier({
      id: 'trukdis-18:bootless',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: ({ entity }) => (entity === PLAYER_ID && dog.bootless ? BOOTLESS : 1),
    });
    if (ctx.view) setupDogView(ctx, dog);
  },
};

export default grincoSuo;

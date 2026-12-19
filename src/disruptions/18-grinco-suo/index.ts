import type { RuleDef } from '../../rules/rule';
import { PLAYER_ID } from '../../sim/simulation';
import { BOOTLESS, Dog, PICKUP_REACH } from './logic';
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
    let grabbedAt = -Infinity;
    ctx.onTick(() => {
      if (dog.step(ctx.player, ctx.world.obstacles).grabbed) grabbedAt = ctx.clock.tick;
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
    ctx.interact({
      id: 'boot',
      get x() {
        return dog.boot?.x ?? 0;
      },
      get z() {
        return dog.boot?.z ?? 0;
      },
      radius: PICKUP_REACH,
      verb: 'act.putOnBoot',
      enabled: () => dog.boot !== null,
      act: () => {
        dog.takeBack(ctx.player, ctx.world.obstacles);
      },
    });

    if (ctx.view) setupDogView(ctx, dog, () => grabbedAt);
  },
};

export default grincoSuo;

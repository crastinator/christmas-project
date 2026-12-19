import type { RuleDef } from '../../rules/rule';
import { treeTaken } from '../claimed';
import { layOutGrove, Simon, TOUCH_REACH, WAKE_RADIUS } from './logic';
import { setupGroveView } from './view';

const uzburtosEgles: RuleDef = {
  id: 'trukdis-15',
  kind: 'disruption',
  day: 15,
  released: '2026-12-16',
  name: 'rules.trukdis15.name',
  description: 'rules.trukdis15.description',
  task: 'rules.trukdis15.task',
  activation: { globes: [1] },
  setup(ctx) {
    const grove = layOutGrove(ctx.world, ctx.rng.fork('grove'), (p) =>
      treeTaken(ctx.zones, p.x, p.z),
    );
    if (!grove) return;
    const simon = new Simon(ctx.rng.fork('simon'));
    const unlock = ctx.addObstacle(grove.barrier);
    const spots = [grove.barrier, ...grove.trees];
    ctx.onTick(() => {
      const { x, z } = ctx.player;
      simon.step(spots.some((p) => Math.hypot(p.x - x, p.z - z) < WAKE_RADIUS));
    }, 'post');
    grove.trees.forEach((tree, i) => {
      ctx.interact({
        id: `tree:${i}`,
        x: tree.x,
        z: tree.z,
        radius: TOUCH_REACH,
        verb: 'act.touch',
        marker: false,
        enabled: () => simon.phase === 'input',
        act: () => {
          if (simon.touch(i, ctx.clock.tick) === 'open') unlock();
        },
      });
    });
    if (ctx.view) setupGroveView(ctx, grove, simon);
  },
};

export default uzburtosEgles;

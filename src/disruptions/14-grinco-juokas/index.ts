import type { RuleDef } from '../../rules/rule';
import { PLAYER_ID } from '../../sim/simulation';
import { Laughter, LETTER_RADIUS, STUN_TICKS } from './logic';
import { setupLaughView } from './view';

const grincoJuokas: RuleDef = {
  id: 'trukdis-14',
  kind: 'disruption',
  day: 14,
  released: '2026-12-15',
  name: 'rules.trukdis14.name',
  description: 'rules.trukdis14.description',
  task: 'rules.trukdis14.task',
  activation: { globes: [4] },
  setup(ctx) {
    const laughter = new Laughter(ctx.world, ctx.rng.fork('laugh'));
    const standing = new Map<number, () => void>();
    let stunTicks = 0;
    let hitAt = -Infinity;
    ctx.onTick(() => {
      if (stunTicks > 0) stunTicks--;
      const step = laughter.step(
        ctx.player,
        ctx.world.obstacles,
        ctx.clock.tick,
        ctx.input.current.camAzimuth,
      );
      for (const l of step.landed) {
        standing.set(l.id, ctx.addObstacle({ x: l.x, z: l.z, r: LETTER_RADIUS }));
      }
      for (const l of step.gone) {
        standing.get(l.id)?.();
        standing.delete(l.id);
      }
      if (step.hit) {
        stunTicks = STUN_TICKS;
        hitAt = ctx.clock.tick;
        ctx.knockback(step.hit.vx, step.hit.vz);
      }
    }, 'post');
    ctx.events.on('globe:complete', () => {
      laughter.calm();
    });
    ctx.events.on('player:respawn', () => {
      stunTicks = 0;
    });

    ctx.stats.addModifier({
      id: 'trukdis-14:stun',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: ({ entity }) => (entity === PLAYER_ID && stunTicks > 0 ? 0 : 1),
    });

    if (ctx.view) setupLaughView(ctx, laughter, () => hitAt);
  },
};

export default grincoJuokas;

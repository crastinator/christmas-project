import type { RuleDef } from '../../rules/rule';
import { ASK_REACH, GUARD_RADIUS, placeGuards, RiddleBook } from './logic';
import { setupGuardView } from './view';

const sniegoSeniai: RuleDef = {
  id: 'trukdis-12',
  kind: 'disruption',
  day: 12,
  released: '2026-12-13',
  name: 'rules.trukdis12.name',
  description: 'rules.trukdis12.description',
  task: 'rules.trukdis12.task',
  activation: { globes: [2] },
  setup(ctx) {
    const guards = placeGuards(ctx.world, ctx.rng.fork('guards'));
    const book = new RiddleBook(ctx.rng.fork('riddles'));
    const verdict = { right: true, at: -Infinity };
    guards.forEach((guard, i) => {
      const unblock = ctx.addObstacle(guard);
      ctx.interact({
        id: `guard:${i}`,
        x: guard.x,
        z: guard.z,
        radius: ASK_REACH,
        bars: GUARD_RADIUS,
        verb: 'act.talk',
        enabled: () => guard.movedAt === null,
        act: () => {
          const asked = book.next();
          ctx.ask(
            {
              title: 'rules.trukdis12.asks',
              question: asked.riddle.question,
              answers: asked.answers,
            },
            (answer) => {
              const right = answer === asked.right;
              verdict.right = right;
              verdict.at = ctx.clock.time;
              if (!right) {
                ctx.respawn();
                return;
              }
              guard.movedAt = ctx.clock.time;
              unblock();
            },
          );
        },
      });
    });
    if (ctx.view) setupGuardView(ctx, guards, verdict);
  },
};

export default sniegoSeniai;

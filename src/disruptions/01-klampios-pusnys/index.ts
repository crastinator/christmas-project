import type { RuleDef } from '../../rules/rule';
import { PLAYER_ID } from '../../sim/simulation';
import { claimOf } from '../claimed';
import { DRIFT_FACTOR, generateDrifts, stepFactor } from './logic';
import { setupDriftView } from './view';

export const DRIFT_TAG = 'drift';

const klampiosPusnys: RuleDef = {
  id: 'trukdis-01',
  kind: 'disruption',
  day: 1,
  released: '2026-12-02',
  name: 'rules.trukdis01.name',
  description: 'rules.trukdis01.description',
  task: 'rules.trukdis01.task',
  activation: { globes: [1, 2, 3] },
  setup(ctx) {
    const drifts = generateDrifts(
      ctx.world,
      ctx.rng,
      ctx.rng.int(4, 6),
      (i) => claimOf(ctx.world, ctx.zones, i) === 2,
    );
    for (const tiles of drifts) {
      if (tiles.length > 0)
        ctx.zones.add({ tags: [DRIFT_TAG, 'slow-movement'], shape: { kind: 'tiles', tiles } });
    }

    // Overlapping drifts don't stack: the target is a single 0.5 whenever any drift is underfoot.
    let factor = 1;
    ctx.onTick(() => {
      const inDrift = ctx.zones.any(ctx.player.x, ctx.player.z, DRIFT_TAG);
      factor = stepFactor(factor, inDrift ? DRIFT_FACTOR : 1);
    }, 'pre');

    ctx.stats.addModifier({
      id: 'trukdis-01:drift',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: ({ entity }) => (entity === PLAYER_ID ? factor : 1),
    });

    if (ctx.view) {
      const src = {
        player: ctx.player,
        clock: ctx.clock,
        inDrift: () => ctx.zones.any(ctx.player.x, ctx.player.z, DRIFT_TAG),
        factor: () => factor,
      };
      setupDriftView(ctx.view, ctx.world, drifts, src, (fn) => {
        ctx.own(fn);
      });
    }
  },
};

export default klampiosPusnys;

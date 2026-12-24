import type { RuleDef } from '../../rules/rule';
import { PLAYER_ID } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import { claimOf } from '../claimed';
import { DELIVER_REACH, Gift, PICKUP_REACH, placeSleigh } from './logic';
import { setupGiftView } from './view';

const sugadintosDovanos: RuleDef = {
  id: 'trukdis-16',
  kind: 'disruption',
  day: 16,
  released: '2026-12-17',
  name: 'rules.trukdis16.name',
  description: 'rules.trukdis16.description',
  task: 'rules.trukdis16.task',
  activation: { globes: [3] },
  setup(ctx) {
    const sleigh = placeSleigh(ctx.world, ctx.rng.fork('sleigh'), (i) =>
      claimOf(ctx.world, ctx.zones, i, true),
    );
    if (!sleigh) return;
    ctx.addObstacle(sleigh);
    const gift = new Gift();
    const { world } = ctx;
    const player = {
      get x() {
        return ctx.player.x;
      },
      get z() {
        return ctx.player.z;
      },
    };
    const atSleigh = () => Math.hypot(player.x - sleigh.x, player.z - sleigh.z) <= DELIVER_REACH;
    /** Solid ground: never on a plank or ice that may fall away with the gift. */
    const firm = () => {
      const i = world.grid.worldToIndex(player.x, player.z);
      return (
        world.grid.has(i, TileFlag.Walkable) &&
        !world.grid.has(i, TileFlag.Fragile) &&
        !world.heights?.rails[i]
      );
    };

    ctx.onTick(() => {
      gift.step();
    }, 'post');
    ctx.stats.addModifier({
      id: 'trukdis-16:weight',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: ({ entity }) => (entity === PLAYER_ID && gift.state === 'carried' ? gift.speed : 1),
    });

    ctx.hands.hold(() => gift.state === 'carried');
    // The ice gives a slow elf as much more time as he needs: walking across stays safe.
    for (const stat of ['fragile.crackTime', 'fragile.breakTime'] as const) {
      ctx.stats.addModifier({
        id: `trukdis-16:${stat}`,
        stat,
        phase: 'mul',
        op: 'mul',
        value: () => (gift.state === 'carried' ? 1 / gift.speed : 1),
      });
    }

    // Hands full: while he carries it the action puts it down, except by the sleigh.
    ctx.interact({
      id: 'gift:put',
      get x() {
        return player.x;
      },
      get z() {
        return player.z;
      },
      radius: 0.5,
      verb: 'act.putDown',
      marker: false,
      passive: true,
      enabled: () => gift.state === 'carried' && !atSleigh() && firm(),
      act: () => {
        gift.putDown(player);
      },
    });
    ctx.interact({
      id: 'gift:take',
      get x() {
        return gift.x;
      },
      get z() {
        return gift.z;
      },
      radius: PICKUP_REACH,
      verb: 'act.pickup',
      enabled: () => gift.state === 'ground' && !ctx.hands.full,
      act: () => {
        gift.pickUp();
      },
    });
    ctx.interact({
      id: 'gift:deliver',
      x: sleigh.x,
      z: sleigh.z,
      radius: DELIVER_REACH,
      verb: 'act.deliver',
      enabled: () => gift.state === 'carried',
      act: () => {
        gift.deliver();
      },
    });

    if (ctx.view) setupGiftView(ctx, gift, sleigh);
  },
};

export default sugadintosDovanos;

import type { RuleDef } from '../../rules/rule';
import { claimOf } from '../claimed';
import {
  ACTION_CLEARANCE,
  clearForMound,
  JUMP_REACH,
  landingSpot,
  MAX_MOUNDS,
  MOUND_LIFE,
  MOUND_RADIUS,
  moundTile,
  moundTiles,
  pickMoundTile,
  STORM_DIM,
  Storms,
  type Mound,
} from './logic';
import { setupBlizzardView } from './view';

const puga: RuleDef = {
  id: 'trukdis-08',
  kind: 'disruption',
  day: 8,
  released: '2026-12-09',
  name: 'rules.trukdis08.name',
  description: 'rules.trukdis08.description',
  task: 'rules.trukdis08.task',
  activation: { globes: [2, 4] },
  setup(ctx) {
    const storms = new Storms(ctx.rng.fork('storms'));
    const tiles = moundTiles(ctx.world);
    const place = ctx.rng.fork('mounds');
    /** A pool of mound slots; each also owns the jump action of the same number. */
    const slots: ({ mound: Mound; remove: () => void } | null)[] = Array.from(
      { length: MAX_MOUNDS },
      () => null,
    );
    const mounds = (): Mound[] => slots.flatMap((s) => (s ? [s.mound] : []));

    const sink = (slot: number): void => {
      slots[slot]?.remove();
      slots[slot] = null;
    };

    const rise = (): void => {
      const slot = slots.indexOf(null);
      if (slot < 0) return;
      const tile = pickMoundTile(
        ctx.world,
        place,
        tiles,
        (i, at) =>
          claimOf(ctx.world, ctx.zones, i, true) < 2 &&
          !ctx.actionNear(at.x, at.z, ACTION_CLEARANCE) &&
          clearForMound(ctx.world, at, ctx.player, mounds()),
      );
      if (tile < 0) return;
      const at = moundTile(ctx.world, tile);
      slots[slot] = {
        mound: { ...at, slot, tile, born: ctx.clock.time },
        remove: ctx.addObstacle({ x: at.x, z: at.z, r: MOUND_RADIUS }),
      };
    };

    slots.forEach((_, slot) => {
      ctx.interact({
        id: `mound:${slot}`,
        get x() {
          return slots[slot]?.mound.x ?? 0;
        },
        get z() {
          return slots[slot]?.mound.z ?? 0;
        },
        radius: JUMP_REACH,
        verb: 'act.jump',
        marker: false,
        enabled: () => slots[slot] !== null,
        act: () => {
          const m = slots[slot]?.mound;
          if (!m) return;
          // Not into a reversed sign (#4), if there is anywhere else.
          const to = landingSpot(ctx.world, m, ctx.player, (p) =>
            ctx.zones.any(p.x, p.z, 'reversed-sign'),
          );
          // Boxed in on every side: the mound gives way rather than trap the elf.
          if (!to) sink(slot);
          else ctx.hop(to.x, to.z);
        },
      });
    });

    ctx.onTick(() => {
      const tick = ctx.clock.tick;
      if (storms.moundDue(tick)) rise();
      for (const m of mounds()) if (ctx.clock.time - m.born >= MOUND_LIFE) sink(m.slot);
      storms.step(tick);
    }, 'post');

    ctx.stats.addModifier({
      id: 'trukdis-08:blizzard',
      stat: 'view.visibility',
      phase: 'mul',
      op: 'mul',
      value: () => 1 - STORM_DIM * storms.level(ctx.clock.tick),
    });

    if (ctx.view) {
      setupBlizzardView(ctx, { level: () => storms.level(ctx.clock.tick), mounds });
    }
  },
};

export default puga;

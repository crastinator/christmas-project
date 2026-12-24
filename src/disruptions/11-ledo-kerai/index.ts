import type { RuleDef } from '../../rules/rule';
import { PLAYER_ID } from '../../sim/simulation';
import { TileFlag } from '../../world/grid';
import { IceSpell, pickTrees, SPELL_TAG, STUN_TICKS, TRIGGER, type SpellTree } from './logic';
import { setupSpellView } from './view';

/** How long the HUD shows the hit. */
const HIT_NOTICE_TICKS = 60;

const ledoKerai: RuleDef = {
  id: 'trukdis-11',
  kind: 'disruption',
  day: 11,
  released: '2026-12-12',
  name: 'rules.trukdis11.name',
  description: 'rules.trukdis11.description',
  task: 'rules.trukdis11.task',
  activation: { globes: [1] },
  setup(ctx) {
    const { grid } = ctx.world;
    const spell = new IceSpell(pickTrees(ctx.world, ctx.rng), grid.radius - 0.3, (x, z) => {
      const i = grid.worldToIndex(x, z);
      return i >= 0 && grid.has(i, TileFlag.Walkable);
    });
    const byZone = new Map(
      spell.trees.map((t) => [
        ctx.zones.add({ tags: [SPELL_TAG], shape: { kind: 'circle', x: t.x, z: t.z, r: TRIGGER } })
          .id,
        t,
      ]),
    );
    const near = new Set<SpellTree>();
    let stunTicks = 0;
    let lastHit = -Infinity;
    /** Runs a change of the spell and tells which trees froze, fired or lost their ice in it. */
    const change = <T>(fn: () => T): T => {
      const before = spell.trees.map((t) => t.state);
      const result = fn();
      spell.trees.forEach((t, i) => {
        if (t.state === before[i] || (t.state === 'calm' && before[i] === 'idle')) return;
        const event =
          t.state === 'freezing' ? 'ice:freeze' : t.state === 'frozen' ? 'ice:volley' : 'ice:thaw';
        ctx.events.emit(event, { x: t.x, z: t.z });
      });
      return result;
    };
    ctx.onTick(() => {
      if (stunTicks > 0) stunTicks--;
      near.clear();
      for (const z of ctx.zones.at(ctx.player.x, ctx.player.z, SPELL_TAG)) {
        const t = byZone.get(z.id);
        if (t) near.add(t);
      }
      const hit = change(() => spell.step(ctx.player, ctx.world.obstacles, near));
      if (!hit) return;
      stunTicks = STUN_TICKS;
      lastHit = ctx.clock.tick;
      ctx.knockback(hit.vx, hit.vz);
      ctx.events.emit('ice:hit', { x: ctx.player.x, z: ctx.player.z });
    }, 'post');
    ctx.events.on('globe:complete', () => {
      change(() => {
        spell.calm();
      });
    });
    ctx.events.on('player:respawn', () => {
      stunTicks = 0;
      lastHit = -Infinity;
      change(() => {
        spell.forget();
      });
    });

    ctx.stats.addModifier({
      id: 'trukdis-11:stun',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: ({ entity }) => (entity === PLAYER_ID && stunTicks > 0 ? 0 : 1),
    });

    if (ctx.view) {
      setupSpellView(ctx, spell, {
        notice: () => ctx.clock.tick - lastHit < HIT_NOTICE_TICKS,
        held: () => stunTicks,
      });
    }
  },
};

export default ledoKerai;

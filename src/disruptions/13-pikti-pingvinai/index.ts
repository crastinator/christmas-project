import type { RuleDef } from '../../rules/rule';
import { PLAYER_ID } from '../../sim/simulation';
import { ARRIVE_POINTS, Flock, SLIDE_STUN } from './logic';
import { type Moments, setupFlockView } from './view';

/** How close to a penguin the elf can hand the gift over. */
const GIVE_REACH = 1.8;

const piktiPingvinai: RuleDef = {
  id: 'trukdis-13',
  kind: 'disruption',
  day: 13,
  released: '2026-12-14',
  name: 'rules.trukdis13.name',
  description: 'rules.trukdis13.description',
  task: 'rules.trukdis13.task',
  activation: { globes: [2] },
  setup(ctx) {
    const flock = new Flock(ctx.world, ctx.rng.fork('penguins'), ({ x, z }) =>
      ctx.zones.any(x, z, 'slow-movement'),
    );
    const at: Moments = { peck: -Infinity, slide: -Infinity, gift: -Infinity };
    let stunTicks = 0;
    const nearest = () => flock.penguins[flock.nearest(ctx.player)] ?? ctx.world.spawn;
    ctx.events.on('cheer', (e) => {
      flock.points = e.total - flock.given;
    });
    ctx.events.on('shake:start', () => {
      flock.shake(true);
    });
    ctx.events.on('shake:settled', () => {
      flock.shake(false);
    });
    ctx.events.on('globe:complete', () => {
      flock.calm();
    });
    ctx.events.on('player:respawn', () => {
      stunTicks = 0;
      flock.rest();
    });
    ctx.interact({
      id: 'gift',
      get x() {
        return nearest().x;
      },
      get z() {
        return nearest().z;
      },
      radius: GIVE_REACH,
      yields: true,
      verb: 'act.gift',
      enabled: () => flock.state === 'attacking' && flock.points >= ARRIVE_POINTS,
      act: () => {
        flock.give();
        at.gift = ctx.clock.tick;
      },
    });
    ctx.stats.addModifier({
      id: 'trukdis-13:stun',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: ({ entity }) => (entity === PLAYER_ID && stunTicks > 0 ? 0 : 1),
    });
    ctx.onTick(() => {
      if (stunTicks > 0) stunTicks--;
      const hit = flock.step(ctx.player, ctx.world.obstacles);
      if (!hit || ctx.player.airborne) return;
      const { x, z } = ctx.player;
      if (hit.kind === 'slide') stunTicks = SLIDE_STUN;
      else if (!ctx.hurt()) return;
      at[hit.kind] = ctx.clock.tick;
      // On his last heart he has already woken up at the start.
      if (ctx.player.x === x && ctx.player.z === z) ctx.knockback(hit.vx, hit.vz);
    }, 'post');
    if (ctx.view) setupFlockView(ctx, flock, at);
  },
};

export default piktiPingvinai;

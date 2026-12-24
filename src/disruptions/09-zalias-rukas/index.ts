import type { RuleDef } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { CLOUD_RADIUS, Fog, FOG_TAG, RELEASE_TIME, SPAWN_CLEARANCE } from './logic';
import { setupFogView } from './view';

/** Closer than this to the start the elf is safe, so a stray cloud can never send him back in a loop. */
const SAFE_AT_START = SPAWN_CLEARANCE - CLOUD_RADIUS;
/** Metres: higher or lower than this he is on another storey, not at the start. */
const START_STOREY = 1;

const zaliasRukas: RuleDef = {
  id: 'trukdis-09',
  kind: 'disruption',
  day: 9,
  released: '2026-12-10',
  name: 'rules.trukdis09.name',
  description: 'rules.trukdis09.description',
  task: 'rules.trukdis09.task',
  activation: { globes: [4] },
  setup(ctx) {
    const fog = new Fog(ctx.world, ctx.rng.fork('fog'));
    const fogZones = fog.clouds.map((cloud) => ({
      cloud,
      id: ctx.zones.add({
        tags: [FOG_TAG],
        shape: { kind: 'circle', x: cloud.x, z: cloud.z, r: CLOUD_RADIUS },
      }).id,
    }));
    let sentBack = -Infinity;
    /** Simulation time (s) the globe was solved: the fog clears. */
    let cleared = Infinity;
    const { spawn } = ctx.world;
    const spawnY = heightAt(ctx.world, spawn.x, spawn.z);
    ctx.onTick(() => {
      fog.step();
      for (const { cloud, id } of fogZones) ctx.zones.move(id, cloud.x, cloud.z);
      if (ctx.clock.time < RELEASE_TIME || ctx.clock.time >= cleared) return;
      const { x, z, y, airborne } = ctx.player;
      if (airborne || !fog.catches(ctx.player)) return;
      const atStart = Math.hypot(x - spawn.x, z - spawn.z) < SAFE_AT_START;
      if (atStart && Math.abs(y - spawnY) < START_STOREY) return;
      ctx.respawn();
      sentBack = ctx.clock.time;
    }, 'post');
    ctx.events.on('globe:complete', () => {
      cleared = ctx.clock.time;
      for (const { id } of fogZones.splice(0)) ctx.zones.remove(id);
    });
    if (ctx.view) setupFogView(ctx, { fog, sentBack: () => sentBack, cleared: () => cleared });
  },
};

export default zaliasRukas;

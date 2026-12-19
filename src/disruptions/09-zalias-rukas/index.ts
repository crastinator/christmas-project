import type { RuleDef } from '../../rules/rule';
import { CLOUD_RADIUS, Fog, FOG_TAG, RELEASE_TIME, SPAWN_CLEARANCE } from './logic';
import { setupFogView } from './view';

/** Closer than this to the start the elf is safe, so a stray cloud can never send him back in a loop. */
const SAFE_AT_START = SPAWN_CLEARANCE - CLOUD_RADIUS;

const zaliasRukas: RuleDef = {
  id: 'trukdis-09',
  kind: 'disruption',
  day: 9,
  released: '2026-12-10',
  name: 'rules.trukdis09.name',
  description: 'rules.trukdis09.description',
  task: 'rules.trukdis09.task',
  activation: { fromGlobe: 4 },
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
    const { spawn } = ctx.world;
    ctx.onTick(() => {
      fog.step();
      for (const { cloud, id } of fogZones) ctx.zones.move(id, cloud.x, cloud.z);
      if (ctx.clock.time < RELEASE_TIME) return;
      const { x, z } = ctx.player;
      if (Math.hypot(x - spawn.x, z - spawn.z) < SAFE_AT_START) return;
      if (!ctx.zones.any(x, z, FOG_TAG)) return;
      ctx.respawn();
      sentBack = ctx.clock.time;
    }, 'post');
    if (ctx.view) setupFogView(ctx, { fog, sentBack: () => sentBack });
  },
};

export default zaliasRukas;

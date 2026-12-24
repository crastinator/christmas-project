import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { hashNoise } from '../../render/noise';
import type { RuleContext } from '../../rules/rule';
import { groundHeight } from '../../render/levelView';
import { smoothstep } from '../../world/shared';
import { CLOUD_RADIUS, FADE_TIME, NOTE_TIME, RELEASE_TIME, type Fog } from './logic';

const PUFFS = 14;

/** What the rule shares with its view. */
export interface FogSource {
  fog: Fog;
  /** Simulation time (s) of the last trip back to the start, or -Infinity. */
  sentBack(): number;
  /** Simulation time (s) the globe was solved, or Infinity. */
  cleared(): number;
}

export function setupFogView(ctx: RuleContext, src: FogSource): void {
  const view = ctx.view;
  if (!view) return;
  const clouds = src.fog.clouds;
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x5fd35a,
    emissive: 0x2f8f2a,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0,
    roughness: 1,
    depthWrite: false,
    flatShading: true,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, clouds.length * PUFFS));
  mesh.name = 'Green_Fog';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  view.addToWorld(mesh);
  ctx.own(() => {
    geo.dispose();
    mat.dispose();
    mesh.dispose();
  });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();

  view.onFrame((alpha) => {
    const now = ctx.clock.time + alpha * DT;
    const gone = smoothstep(0, FADE_TIME, now - src.cleared());
    mat.opacity = 0.42 * smoothstep(0, RELEASE_TIME, now) * (1 - gone);
    mesh.visible = gone < 1;
    clouds.forEach((c, k) => {
      for (let i = 0; i < PUFFS; i++) {
        const n = k * PUFFS + i;
        const a = hashNoise(n * 3 + 1) * Math.PI * 2 + now * (0.25 + 0.2 * hashNoise(n));
        const r = CLOUD_RADIUS * (0.15 + 0.6 * hashNoise(n * 5 + 2));
        const size = CLOUD_RADIUS * (0.35 + 0.25 * hashNoise(n * 7 + 3));
        const bob = Math.sin(now * 0.8 + n) * 0.08;
        const x = c.x + Math.cos(a) * r;
        const z = c.z + Math.sin(a) * r;
        // The terraces lift the whole cloud; on the flat globes only the drawn ground rolls.
        const ground = ctx.world.heights ? c.y : groundHeight(ctx.world, x, z);
        p.set(x, ground + 0.3 + 1.1 * hashNoise(n * 11) + bob, z);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a);
        mesh.setMatrixAt(n, m.compose(p, q, s.set(size, size * 0.8, size)));
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  view.addIndicator({
    id: 'trukdis-09:sent-back',
    text: () => t('hud.fogBack'),
    visible: () => ctx.clock.time - src.sentBack() < NOTE_TIME,
  });
}

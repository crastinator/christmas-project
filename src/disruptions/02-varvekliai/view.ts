import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import type { RuleViewContext } from '../../rules/rule';
import type { SimClock } from '../../sim/clock';
import { FALL_TICKS, HIT_RADIUS, TREMBLE_TICKS, fallDrop, type Icicle } from './logic';

/** Each icicle is drawn as a cluster: one long spike and two short ones beside it. */
const CLUSTER = [
  { dx: 0, dz: 0, len: 1 },
  { dx: 0.12, dz: 0.06, len: 0.55 },
  { dx: -0.11, dz: 0.07, len: 0.4 },
] as const;
const SHARDS_PER_ICICLE = 8;
const SHARD_POOL = SHARDS_PER_ICICLE * 6;
const SHARD_LIFE = 0.7;
const SHARD_GRAVITY = 9;
const REGROW_SHOW = 0.6;

export interface IcicleViewSource {
  readonly clock: SimClock;
  hitNotice(): boolean;
}

export function setupIcicleView(
  view: RuleViewContext,
  icicles: readonly Icicle[],
  src: IcicleViewSource,
  own: (dispose: () => void) => void,
): void {
  if (icicles.length === 0) return;
  const track = <T extends THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh>(
    res: T,
  ): T => {
    own(() => {
      res.dispose();
    });
    return res;
  };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  // A unit cone hanging from its base at the origin, tip at y = -1.
  const spikeGeo = track(new THREE.ConeGeometry(0.13, 1, 6).rotateX(Math.PI).translate(0, -0.5, 0));
  const spikes = track(
    new THREE.InstancedMesh(
      spikeGeo,
      track(
        new THREE.MeshStandardMaterial({
          color: 0xdff4ff,
          emissive: 0x9ad6ff,
          emissiveIntensity: 0.9,
          roughness: 0.15,
          metalness: 0.1,
          transparent: true,
          opacity: 0.88,
          flatShading: true,
        }),
      ),
      icicles.length * CLUSTER.length,
    ),
  );
  spikes.castShadow = true;
  spikes.frustumCulled = false;
  view.addToWorld(spikes);

  const markers = track(
    new THREE.InstancedMesh(
      track(new THREE.RingGeometry(HIT_RADIUS * 0.55, HIT_RADIUS, 24).rotateX(-Math.PI / 2)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0x2a3d6e,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        }),
      ),
      icicles.length,
    ),
  );
  markers.frustumCulled = false;
  markers.renderOrder = 1;
  view.addToWorld(markers);

  const shards = track(
    new THREE.InstancedMesh(
      track(new THREE.TetrahedronGeometry(0.06, 0)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xe4f6ff,
          emissive: 0x7fc8ff,
          emissiveIntensity: 0.6,
          flatShading: true,
        }),
      ),
      SHARD_POOL,
    ),
  );
  shards.frustumCulled = false;
  for (let i = 0; i < SHARD_POOL; i++) shards.setMatrixAt(i, hidden);
  const shardBirth = new Float64Array(SHARD_POOL).fill(-Infinity);
  const shardData = new Float32Array(SHARD_POOL * 5);
  const shardGround = new Float32Array(SHARD_POOL);
  let nextShard = 0;
  view.addToWorld(shards);

  const prevState = icicles.map((c) => c.state);
  const regrown = icicles.map(() => false);

  // Idle icicles stand still: upload only while one moves, and once more when it settles.
  let wasMoving = true;
  view.onFrame((alpha) => {
    const now = src.clock.time + alpha * DT;
    let moving = false;
    for (const [i, c] of icicles.entries()) {
      // Ticks into the current state, interpolated between sim steps.
      const ticks = c.t + alpha;
      let ox = 0;
      let oz = 0;
      let drop = 0;
      let grow = 1;
      if (c.state === 'trembling') {
        const k = Math.min(1, ticks / TREMBLE_TICKS);
        const amp = 0.012 + 0.03 * k;
        ox = Math.sin(now * 70 + i) * amp;
        oz = Math.cos(now * 53 + i * 2) * amp;
      } else if (c.state === 'falling') {
        drop = fallDrop(c, ticks);
      } else if (c.state === 'shattered') {
        grow = 0;
      } else if (regrown[i] && c.t * DT < REGROW_SHOW) {
        grow = Math.min(1, (c.t * DT) / REGROW_SHOW);
      }
      if (
        c.state !== prevState[i] ||
        c.state === 'trembling' ||
        c.state === 'falling' ||
        (grow > 0 && grow < 1)
      )
        moving = true;

      CLUSTER.forEach((part, j) => {
        const n = i * CLUSTER.length + j;
        const len = c.length * part.len * grow;
        if (len <= 0) {
          spikes.setMatrixAt(n, hidden);
          return;
        }
        p.set(c.x + part.dx + ox, c.y - drop, c.z + part.dz + oz);
        q.identity();
        s.set(grow, len, grow);
        spikes.setMatrixAt(n, m.compose(p, q, s));
      });

      if (c.state === 'trembling' || c.state === 'falling') {
        const k =
          c.state === 'trembling'
            ? Math.min(1, ticks / TREMBLE_TICKS)
            : 1 + Math.min(1, ticks / FALL_TICKS) * 0.1;
        p.set(c.x, c.ground + 0.02, c.z);
        q.identity();
        s.set(0.4 + 0.6 * k, 1, 0.4 + 0.6 * k);
        markers.setMatrixAt(i, m.compose(p, q, s));
      } else {
        markers.setMatrixAt(i, hidden);
      }

      if (c.state === 'shattered' && prevState[i] !== 'shattered') {
        burst(c, now);
        regrown[i] = true;
      }
      prevState[i] = c.state;
    }
    if (moving || wasMoving) {
      spikes.instanceMatrix.needsUpdate = true;
      markers.instanceMatrix.needsUpdate = true;
    }
    wasMoving = moving;

    let dirty = false;
    for (let i = 0; i < SHARD_POOL; i++) {
      const born = shardBirth[i] ?? -Infinity;
      if (born === -Infinity) continue;
      dirty = true;
      const age = now - born;
      if (age >= SHARD_LIFE) {
        shardBirth[i] = -Infinity;
        shards.setMatrixAt(i, hidden);
        continue;
      }
      const o = i * 5;
      const y =
        Math.max(0.03, 0.05 + (shardData[o + 4] ?? 0) * age - 0.5 * SHARD_GRAVITY * age * age) +
        (shardGround[i] ?? 0);
      p.set(
        (shardData[o] ?? 0) + (shardData[o + 2] ?? 0) * age,
        y,
        (shardData[o + 1] ?? 0) + (shardData[o + 3] ?? 0) * age,
      );
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, age * 9 + i);
      const size = 1 - (age / SHARD_LIFE) ** 2;
      s.set(size, size, size);
      shards.setMatrixAt(i, m.compose(p, q, s));
    }
    if (dirty) shards.instanceMatrix.needsUpdate = true;
  });

  function burst(c: Icicle, now: number): void {
    for (let k = 0; k < SHARDS_PER_ICICLE; k++) {
      const slot = nextShard;
      nextShard = (nextShard + 1) % SHARD_POOL;
      const a = ((k + 0.37 * (c.id % 3)) / SHARDS_PER_ICICLE) * Math.PI * 2;
      const v = 1.1 + 0.6 * ((k * 7 + c.id) % 5) * 0.25;
      shardBirth[slot] = now;
      shardGround[slot] = c.ground;
      shardData.set([c.x, c.z, Math.cos(a) * v, Math.sin(a) * v, 2 + (k % 3) * 0.6], slot * 5);
    }
  }

  view.addIndicator({
    id: 'trukdis-02:hit',
    text: () => t('hud.icicleHit'),
    visible: () => src.hitNotice(),
  });
}

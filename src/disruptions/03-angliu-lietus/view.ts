import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { hashNoise as noise } from '../../render/noise';
import type { RuleViewContext } from '../../rules/rule';
import type { SimClock } from '../../sim/clock';
import { FLIGHT_TICKS, lumpPosition, type CoalRain } from './logic';

const MAX_LUMPS = 12;
const BITS_PER_IMPACT = 7;
const BIT_POOL = BITS_PER_IMPACT * 8;
const BIT_LIFE = 4;
const BIT_FLY = 0.45;
const PUFFS_PER_IMPACT = 10;
const PUFF_POOL = PUFFS_PER_IMPACT * 6;
const PUFF_LIFE = 2.6;

export function setupCoalView(
  view: RuleViewContext,
  rain: CoalRain,
  clock: SimClock,
  own: (dispose: () => void) => void,
  height: (x: number, z: number) => number = () => 0,
): void {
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
  const axis = new THREE.Vector3(1, 0.4, 0.2).normalize();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const pool = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh => {
    const mesh = track(new THREE.InstancedMesh(track(geo), track(mat), n));
    mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, hidden);
    view.addToWorld(mesh);
    return mesh;
  };

  // Smouldering coal: black with an ember glow so it reads against the night sky.
  const lumps = pool(
    new THREE.DodecahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({
      color: 0x1a1614,
      emissive: 0xff5a1f,
      emissiveIntensity: 0.35,
      roughness: 0.9,
      flatShading: true,
    }),
    MAX_LUMPS,
  );
  lumps.castShadow = true;
  const markers = pool(
    new THREE.CircleGeometry(0.45, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x120d0a,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
    MAX_LUMPS,
  );
  markers.renderOrder = 1;
  const bits = pool(
    new THREE.TetrahedronGeometry(0.08, 0),
    new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 1, flatShading: true }),
    BIT_POOL,
  );
  const puffs = pool(
    new THREE.IcosahedronGeometry(0.35, 1),
    new THREE.MeshStandardMaterial({
      color: 0x2a2624,
      transparent: true,
      opacity: 0.6,
      roughness: 1,
      depthWrite: false,
    }),
    PUFF_POOL,
  );

  const bitBirth = new Float64Array(BIT_POOL).fill(-Infinity);
  const bitData = new Float32Array(BIT_POOL * 4);
  const puffBirth = new Float64Array(PUFF_POOL).fill(-Infinity);
  const puffData = new Float32Array(PUFF_POOL * 5);
  let nextBit = 0;
  let nextPuff = 0;
  let lastImpact = rain.impacts.at(-1)?.id ?? 0;

  // Between volleys nothing flies: upload only while coal is in the air, and once after.
  let wasFlying = true;
  view.onFrame((alpha) => {
    const now = clock.time + alpha * DT;

    let flying = false;
    for (let i = 0; i < MAX_LUMPS; i++) {
      const c = rain.lumps[i];
      if (c) flying = true;
      if (!c || c.wait > 0) {
        lumps.setMatrixAt(i, hidden);
        markers.setMatrixAt(i, hidden);
        continue;
      }
      const ticks = c.t + alpha;
      const pos = lumpPosition(c, ticks);
      q.setFromAxisAngle(axis, ticks * 0.25);
      const ground = height(c.x, c.z);
      const k = Math.min(1, ticks / FLIGHT_TICKS);
      lumps.setMatrixAt(i, m.compose(p.set(pos.x, pos.y + ground * k, pos.z), q, s.set(1, 1, 1)));
      const r = 0.3 + 0.7 * k;
      q.identity();
      markers.setMatrixAt(i, m.compose(p.set(c.x, ground + 0.025, c.z), q, s.set(r, 1, r)));
    }
    if (flying || wasFlying) {
      lumps.instanceMatrix.needsUpdate = true;
      markers.instanceMatrix.needsUpdate = true;
    }
    wasFlying = flying;

    for (const hit of rain.impacts) {
      if (hit.id <= lastImpact) continue;
      lastImpact = hit.id;
      burst(hit.id, hit.x, hit.z, now);
    }

    let dirty = false;
    for (let i = 0; i < BIT_POOL; i++) {
      const born = bitBirth[i] ?? -Infinity;
      if (born === -Infinity) continue;
      dirty = true;
      const age = now - born;
      if (age >= BIT_LIFE) {
        bitBirth[i] = -Infinity;
        bits.setMatrixAt(i, hidden);
        continue;
      }
      const o = i * 4;
      const fly = Math.min(age, BIT_FLY);
      const y = Math.max(0.03, 4 * fly * (BIT_FLY - fly) * 2.2);
      p.set(
        (bitData[o] ?? 0) + (bitData[o + 2] ?? 0) * fly,
        y + height(bitData[o] ?? 0, bitData[o + 1] ?? 0),
        (bitData[o + 1] ?? 0) + (bitData[o + 3] ?? 0) * fly,
      );
      q.setFromAxisAngle(axis, i + fly * 12);
      // Bits sink into the snow over their last second.
      const size = Math.min(1, (BIT_LIFE - age) / 1);
      bits.setMatrixAt(i, m.compose(p, q, s.set(size, size, size)));
    }
    if (dirty) bits.instanceMatrix.needsUpdate = true;

    dirty = false;
    for (let i = 0; i < PUFF_POOL; i++) {
      const born = puffBirth[i] ?? -Infinity;
      if (born === -Infinity) continue;
      dirty = true;
      const age = now - born;
      if (age >= PUFF_LIFE) {
        puffBirth[i] = -Infinity;
        puffs.setMatrixAt(i, hidden);
        continue;
      }
      const o = i * 5;
      const k = age / PUFF_LIFE;
      const spread = 1 - (1 - k) ** 3;
      p.set(
        (puffData[o] ?? 0) + (puffData[o + 2] ?? 0) * spread,
        height(puffData[o] ?? 0, puffData[o + 1] ?? 0) +
          0.25 +
          1.6 * spread * (puffData[o + 4] ?? 1),
        (puffData[o + 1] ?? 0) + (puffData[o + 3] ?? 0) * spread,
      );
      q.identity();
      const size = (0.5 + 1.4 * spread) * (1 - k * k);
      puffs.setMatrixAt(i, m.compose(p, q, s.set(size, size, size)));
    }
    if (dirty) puffs.instanceMatrix.needsUpdate = true;
  });

  function burst(id: number, x: number, z: number, now: number): void {
    for (let k = 0; k < BITS_PER_IMPACT; k++) {
      const slot = nextBit;
      nextBit = (nextBit + 1) % BIT_POOL;
      const a = ((k + noise(id * 7 + k)) / BITS_PER_IMPACT) * Math.PI * 2;
      const v = 1.2 + noise(id * 13 + k) * 1.6;
      bitBirth[slot] = now;
      bitData.set([x, z, Math.cos(a) * v, Math.sin(a) * v], slot * 4);
    }
    for (let k = 0; k < PUFFS_PER_IMPACT; k++) {
      const slot = nextPuff;
      nextPuff = (nextPuff + 1) % PUFF_POOL;
      const a = (k / PUFFS_PER_IMPACT) * Math.PI * 2;
      const r = 0.6 + noise(id * 3 + k) * 0.9;
      puffBirth[slot] = now;
      puffData.set([x, z, Math.cos(a) * r, Math.sin(a) * r, 0.5 + noise(id + k * 5)], slot * 5);
    }
  }

  view.addIndicator({
    id: 'trukdis-03:smoke',
    text: () => t('hud.smoke'),
    visible: () => rain.level > 0,
  });
}

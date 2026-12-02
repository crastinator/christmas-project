import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { PALETTE } from '../../render/palette';
import type { PlayerView, RuleViewContext } from '../../rules/rule';
import type { SimClock } from '../../sim/clock';
import type { WorldData } from '../../world/flatWorld';
import {
  FootprintTrail,
  MOUND_RADIUS,
  MOUND_Y,
  moundHeight,
  moundScaleY,
  tileNoise,
} from './logic';

// Prints only appear in drifts (half speed): room for 8 s of walking at up to 2.4x base speed.
const MAX_PRINTS = 96;
const PRINT_LIFE = 8;
const PRINT_LIFT = 0.012;
const MAX_PRINT_SLOPE = 1.2;
const PUFF_PARTICLES = 10;
const PUFF_POOL = PUFF_PARTICLES * 3;
const PUFF_LIFE = 0.6;
const PUFF_GRAVITY = 5;
const SNOW_EMISSIVE = 0xcfe0ff;

export interface DriftViewSource {
  readonly player: PlayerView;
  readonly clock: SimClock;
  inDrift(): boolean;
  factor(): number;
}

export function setupDriftView(
  view: RuleViewContext,
  world: WorldData,
  drifts: readonly (readonly number[])[],
  src: DriftViewSource,
  own: (dispose: () => void) => void,
): void {
  const tileSet = new Set(drifts.flat());
  const tiles = [...tileSet];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const normal = new THREE.Vector3();
  const yaw = new THREE.Quaternion();

  const track = <T extends THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh>(
    res: T,
  ): T => {
    own(() => {
      res.dispose();
    });
    return res;
  };

  if (tiles.length > 0) {
    const mounds = track(
      new THREE.InstancedMesh(
        track(new THREE.SphereGeometry(MOUND_RADIUS, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: SNOW_EMISSIVE,
            emissiveIntensity: 0.25,
            roughness: 0.6,
            flatShading: true,
          }),
        ),
        tiles.length,
      ),
    );
    mounds.receiveShadow = true;
    mounds.castShadow = true;
    tiles.forEach((idx, n) => {
      const tp = world.grid.pos(idx);
      const c = world.grid.tileCenter(tp.x, tp.z);
      p.set(c.x, MOUND_Y, c.z);
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tileNoise(idx) * Math.PI * 2);
      s.set(1, moundScaleY(idx), 1);
      mounds.setMatrixAt(n, m.compose(p, q, s));
    });
    view.addToWorld(mounds);
  }

  const printGeo = track(new THREE.CircleGeometry(0.09, 8).rotateX(-Math.PI / 2));
  const prints = track(
    new THREE.InstancedMesh(
      printGeo,
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: SNOW_EMISSIVE,
          emissiveIntensity: 0.25,
          roughness: 1,
        }),
      ),
      MAX_PRINTS,
    ),
  );
  prints.frustumCulled = false;
  const printBirth = new Float64Array(MAX_PRINTS).fill(-Infinity);
  const dent = new THREE.Color(PALETTE.shadowBlue).multiplyScalar(0.75);
  const snow = new THREE.Color(PALETTE.snow);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < MAX_PRINTS; i++) {
    prints.setMatrixAt(i, hidden);
    prints.setColorAt(i, snow);
  }
  let nextPrint = 0;
  view.addToWorld(prints);

  const puffs = track(
    new THREE.InstancedMesh(
      track(new THREE.IcosahedronGeometry(0.07, 0)),
      track(
        new THREE.MeshStandardMaterial({ color: PALETTE.snow, roughness: 0.9, flatShading: true }),
      ),
      PUFF_POOL,
    ),
  );
  puffs.frustumCulled = false;
  const puffBirth = new Float64Array(PUFF_POOL).fill(-Infinity);
  const puffData = new Float32Array(PUFF_POOL * 6);
  for (let i = 0; i < PUFF_POOL; i++) puffs.setMatrixAt(i, hidden);
  let nextPuff = 0;
  let puffCount = 0;
  view.addToWorld(puffs);

  const trail = new FootprintTrail();
  let wasInDrift = src.inDrift();

  view.onFrame((alpha) => {
    const now = src.clock.time + alpha * DT;
    const inDrift = src.inDrift();
    const { x, z } = src.player;

    const fp = trail.update(x, z, inDrift);
    if (fp) {
      const slot = nextPrint;
      nextPrint = (nextPrint + 1) % MAX_PRINTS;
      printBirth[slot] = now;
      const h = moundHeight(world, tileSet, fp.x, fp.z);
      const e = 0.05;
      const gx =
        moundHeight(world, tileSet, fp.x - e, fp.z) - moundHeight(world, tileSet, fp.x + e, fp.z);
      const gz =
        moundHeight(world, tileSet, fp.x, fp.z - e) - moundHeight(world, tileSet, fp.x, fp.z + e);
      // The analytic mound is near-vertical at its rim; cap the tilt so rim prints don't stand up.
      const tilt = Math.min(1, (2 * e * MAX_PRINT_SLOPE) / (Math.hypot(gx, gz) || 1));
      normal.set(gx * tilt, 2 * e, gz * tilt).normalize();
      p.set(fp.x, h + PRINT_LIFT, fp.z);
      q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal).multiply(
        yaw.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, fp.angle),
      );
      s.set(1, 1, 1.7);
      prints.setMatrixAt(slot, m.compose(p, q, s));
      prints.instanceMatrix.needsUpdate = true;
    }
    let colorsDirty = false;
    for (let i = 0; i < MAX_PRINTS; i++) {
      const born = printBirth[i] ?? -Infinity;
      if (born === -Infinity) continue;
      const k = (now - born) / PRINT_LIFE;
      if (k >= 1) {
        printBirth[i] = -Infinity;
        prints.setMatrixAt(i, hidden);
        prints.instanceMatrix.needsUpdate = true;
        prints.setColorAt(i, snow);
      } else {
        prints.setColorAt(i, tmpColor.copy(dent).lerp(snow, k * k));
      }
      colorsDirty = true;
    }
    if (colorsDirty && prints.instanceColor) prints.instanceColor.needsUpdate = true;

    if (inDrift && !wasInDrift) {
      puffCount++;
      const baseY = moundHeight(world, tileSet, x, z);
      for (let k = 0; k < PUFF_PARTICLES; k++) {
        const slot = nextPuff;
        nextPuff = (nextPuff + 1) % PUFF_POOL;
        const r = tileNoise(puffCount * 31 + k);
        const a = ((k + r) / PUFF_PARTICLES) * Math.PI * 2;
        const h = 0.6 + r * 0.5;
        puffBirth[slot] = now;
        puffData.set([x, z, Math.sin(a) * h, Math.cos(a) * h, 1.3 + r * 0.6, baseY], slot * 6);
      }
    }
    wasInDrift = inDrift;

    let puffsDirty = false;
    for (let i = 0; i < PUFF_POOL; i++) {
      const born = puffBirth[i] ?? -Infinity;
      if (born === -Infinity) continue;
      const age = now - born;
      puffsDirty = true;
      if (age >= PUFF_LIFE) {
        puffBirth[i] = -Infinity;
        puffs.setMatrixAt(i, hidden);
        continue;
      }
      const o = i * 6;
      const vy = puffData[o + 4] ?? 0;
      const px = (puffData[o] ?? 0) + (puffData[o + 2] ?? 0) * age;
      const pz = (puffData[o + 1] ?? 0) + (puffData[o + 3] ?? 0) * age;
      const ground = moundHeight(world, tileSet, px, pz);
      const rise = 0.15 + vy * age - 0.5 * PUFF_GRAVITY * age * age;
      p.set(px, Math.max(ground, (puffData[o + 5] ?? 0) + rise), pz);
      const size = 1 - age / PUFF_LIFE;
      s.set(size, size, size);
      q.identity();
      puffs.setMatrixAt(i, m.compose(p, q, s));
    }
    if (puffsDirty) puffs.instanceMatrix.needsUpdate = true;
  });

  view.addIndicator({
    id: 'trukdis-01:drift',
    text: () => t('hud.drift'),
    visible: () => src.factor() < 1,
  });
}

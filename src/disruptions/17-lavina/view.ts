import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import type { RuleContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { BAUBLE_RADIUS, type Avalanche, type Bauble } from './logic';

const PALETTE = [0xc8202f, 0xe0a82a, 0x2a5bc8, 0xcfd6e0];
const MAX_BAUBLES = 48;
const MAX_PUFFS = 256;
const MAX_SHARDS = 192;
const SHARDS_EACH = 12;
const PUFF_LIFE = 0.7;
const SHARD_LIFE = 0.9;
const GRAVITY = 9;
const HIT_NOTICE = 1.2;

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  color: number;
}

/** Draws the rolling baubles; returns the call that bursts one into shards. */
export function setupAvalancheView(
  ctx: RuleContext,
  avalanche: Avalanche,
  hitAt: () => number,
): (b: Bauble) => void {
  const view = ctx.view;
  if (!view) return () => undefined;
  const ballGeo = new THREE.IcosahedronGeometry(BAUBLE_RADIUS, 2);
  const capGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.14, 8).translate(
    0,
    BAUBLE_RADIUS + 0.05,
    0,
  );
  const loopGeo = new THREE.TorusGeometry(0.07, 0.022, 6, 12).translate(0, BAUBLE_RADIUS + 0.16, 0);
  const puffGeo = new THREE.IcosahedronGeometry(0.18, 0);
  const shardGeo = new THREE.TetrahedronGeometry(0.09);
  const ballMat = new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.22 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9b45a,
    metalness: 0.8,
    roughness: 0.3,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.9,
    flatShading: true,
  });
  const shardMat = new THREE.MeshStandardMaterial({
    metalness: 0.6,
    roughness: 0.2,
    flatShading: true,
  });

  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, name: string) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    view.addToWorld(mesh);
    return mesh;
  };
  const balls = instanced(ballGeo, ballMat, MAX_BAUBLES, 'Avalanche_Baubles');
  const caps = instanced(capGeo, goldMat, MAX_BAUBLES, 'Avalanche_Bauble_Caps');
  const loops = instanced(loopGeo, goldMat, MAX_BAUBLES, 'Avalanche_Bauble_Loops');
  const puffs = instanced(puffGeo, snowMat, MAX_PUFFS, 'Avalanche_Snow');
  const shards = instanced(shardGeo, shardMat, MAX_SHARDS, 'Avalanche_Shards');
  ctx.own(() => {
    for (const g of [ballGeo, capGeo, loopGeo, puffGeo, shardGeo]) g.dispose();
    for (const mat of [ballMat, goldMat, snowMat, shardMat]) mat.dispose();
    for (const mesh of [balls, caps, loops, puffs, shards]) mesh.dispose();
  });

  // Presentation-only scatter: a small LCG keeps the sim's seeded streams untouched.
  let seed = 0x2f6b1a;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const puffList: Particle[] = [];
  const shardList: Particle[] = [];
  const spin = new Map<number, { q: THREE.Quaternion; x: number; z: number }>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const color = new THREE.Color();
  const one = new THREE.Vector3(1, 1, 1);

  const puff = (x: number, y: number, z: number, up: number): void => {
    if (puffList.length >= MAX_PUFFS) puffList.shift();
    puffList.push({
      x: x + (rand() - 0.5) * 0.5,
      y,
      z: z + (rand() - 0.5) * 0.5,
      vx: (rand() - 0.5) * 0.6,
      vy: up * (0.5 + rand()),
      vz: (rand() - 0.5) * 0.6,
      age: 0,
      life: PUFF_LIFE * (0.6 + rand() * 0.8),
      size: 0.6 + rand() * 0.8,
      color: 0,
    });
  };

  const step = (list: Particle[], dt: number, gravity: number): void => {
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      if (!o) continue;
      o.age += dt;
      if (o.age >= o.life) {
        list.splice(i, 1);
        continue;
      }
      o.vy -= gravity * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
    }
  };

  let last = -1;
  view.onFrame((alpha) => {
    const now = (ctx.clock.tick + alpha) * DT;
    const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, now - last));
    last = now;

    const from = avalanche.releaseFrom;
    if (avalanche.rumbling && from.length > 0 && rand() < 0.6) {
      const at = from[Math.floor(rand() * from.length)];
      if (at) puff(at.x, heightAt(ctx.world, at.x, at.z) + 0.2, at.z, 1.5);
    }

    const live = new Set<number>();
    let n = 0;
    for (const b of avalanche.baubles) {
      if (n >= MAX_BAUBLES) break;
      live.add(b.id);
      const x = b.x - b.vx * DT * (1 - alpha);
      const z = b.z - b.vz * DT * (1 - alpha);
      let r = spin.get(b.id);
      if (!r) {
        r = { q: new THREE.Quaternion(), x, z };
        spin.set(b.id, r);
      }
      const dx = x - r.x;
      const dz = z - r.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-5) {
        axis.set(dz / d, 0, -dx / d);
        r.q.premultiply(turn.setFromAxisAngle(axis, d / BAUBLE_RADIUS));
        if (rand() < 0.5) puff(x, heightAt(ctx.world, x, z) + 0.1, z, 0.8);
      }
      r.x = x;
      r.z = z;
      const y = heightAt(ctx.world, x, z) + BAUBLE_RADIUS + 0.02;
      m.compose(p.set(x, y, z), r.q, one);
      balls.setMatrixAt(n, m);
      caps.setMatrixAt(n, m);
      loops.setMatrixAt(n, m);
      balls.setColorAt(n, color.setHex(PALETTE[b.color] ?? 0xc8202f));
      n++;
    }
    for (const id of spin.keys()) if (!live.has(id)) spin.delete(id);
    for (const mesh of [balls, caps, loops]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (balls.instanceColor) balls.instanceColor.needsUpdate = true;

    step(puffList, dt, -0.4);
    step(shardList, dt, GRAVITY);
    q.identity();
    puffList.forEach((o, i) => {
      const k = 1 - o.age / o.life;
      puffs.setMatrixAt(i, m.compose(p.set(o.x, o.y, o.z), q, s.setScalar(o.size * k)));
    });
    puffs.count = puffList.length;
    puffs.instanceMatrix.needsUpdate = true;
    shardList.forEach((o, i) => {
      const k = 1 - o.age / o.life;
      turn.setFromAxisAngle(axis.set(o.vx, 1, o.vz).normalize(), o.age * 12);
      shards.setMatrixAt(i, m.compose(p.set(o.x, Math.max(o.y, 0), o.z), turn, s.setScalar(k)));
      shards.setColorAt(i, color.setHex(o.color));
    });
    shards.count = shardList.length;
    shards.instanceMatrix.needsUpdate = true;
    if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
  });

  const since = (tick: number) => (ctx.clock.tick - tick) * DT;
  view.addIndicator({
    id: 'trukdis-17:rumble',
    text: () => t('hud.avalanche'),
    visible: () => avalanche.rumbling,
  });
  view.addIndicator({
    id: 'trukdis-17:hit',
    text: () => t('hud.baubleHit'),
    visible: () => since(hitAt()) < HIT_NOTICE,
  });

  return (b) => {
    const ground = heightAt(ctx.world, b.x, b.z);
    const hex = PALETTE[b.color] ?? 0xc8202f;
    for (let i = 0; i < SHARDS_EACH; i++) {
      if (shardList.length >= MAX_SHARDS) shardList.shift();
      const a = rand() * Math.PI * 2;
      const v = 1.5 + rand() * 2.5;
      shardList.push({
        x: b.x,
        y: ground + BAUBLE_RADIUS,
        z: b.z,
        vx: Math.cos(a) * v,
        vy: 2 + rand() * 3,
        vz: Math.sin(a) * v,
        age: 0,
        life: SHARD_LIFE,
        size: 1,
        color: hex,
      });
    }
    for (let i = 0; i < 4; i++) puff(b.x, ground + 0.3, b.z, 1);
  };
}

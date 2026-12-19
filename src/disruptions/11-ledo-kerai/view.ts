import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { hashNoise } from '../../render/noise';
import { groundHeight } from '../../render/levelView';
import type { RuleContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { smoothstep } from '../../world/shared';
import { FREEZE_TICKS, NEEDLES, type IceSpell } from './logic';

/** Needles fly at the elf's chest. */
const NEEDLE_Y = 0.7;
/** Seconds the ice takes to thaw off a tree when it wakes up again. */
const THAW = 1.2;
/** Size of the ice shell over a tree of scale 1 (the kit's spruce). */
const SHELL_R = 0.95;
const SHELL_H = 2.7;

export function setupSpellView(ctx: RuleContext, spell: IceSpell, hitNotice: () => boolean): void {
  const view = ctx.view;
  if (!view) return;
  const trees = spell.trees;
  const shellGeo = new THREE.ConeGeometry(SHELL_R, SHELL_H, 7, 1, true).translate(
    0,
    SHELL_H / 2,
    0,
  );
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xbfe9ff,
    emissive: 0x4fb4ff,
    emissiveIntensity: 0.5,
    transparent: true,
    opacity: 0.55,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringGeo = new THREE.RingGeometry(0.7, 0.95, 24).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x7fd0ff,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const needleGeo = new THREE.ConeGeometry(0.05, 0.5, 5).rotateZ(-Math.PI / 2);
  const needleMat = new THREE.MeshStandardMaterial({
    color: 0xe6f7ff,
    emissive: 0x7fd0ff,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  const maxNeedles = Math.max(1, trees.length * NEEDLES);
  const shells = new THREE.InstancedMesh(shellGeo, shellMat, Math.max(1, trees.length));
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, Math.max(1, trees.length));
  const needles = new THREE.InstancedMesh(needleGeo, needleMat, maxNeedles);
  shells.name = 'Ice_Spell_Shells';
  rings.name = 'Ice_Spell_Rings';
  for (const mesh of [shells, rings, needles]) {
    mesh.frustumCulled = false;
    view.addToWorld(mesh);
  }
  rings.renderOrder = 1;
  ctx.own(() => {
    for (const r of [
      shellGeo,
      shellMat,
      ringGeo,
      ringMat,
      needleGeo,
      needleMat,
      shells,
      rings,
      needles,
    ])
      r.dispose();
  });

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  /** Sim tick each tree last changed state, for the grow and thaw animations. */
  const since = trees.map(() => 0);
  const seen = trees.map((tr) => tr.state);

  view.onFrame((alpha) => {
    const tick = ctx.clock.tick + alpha;
    const now = tick * DT;
    trees.forEach((tr, i) => {
      if (seen[i] !== tr.state) {
        seen[i] = tr.state;
        since[i] = ctx.clock.tick;
      }
      const scale = ctx.world.trees[tr.index]?.scale ?? 1;
      // Many spruces stand up on the wooded terraces: sit the ice where the tree itself stands.
      const ground = groundHeight(ctx.world, tr.x, tr.z);
      const age = (tick - (since[i] ?? 0)) * DT;
      let ice: number;
      if (tr.state === 'freezing') ice = smoothstep(0, FREEZE_TICKS * DT, age);
      else if (tr.state === 'frozen') ice = 1;
      // Thawing after a volley; a tree that never fired has no ice to lose.
      else ice = tr.volleys > 0 ? 1 - smoothstep(0, THAW, age) : 0;
      // A quiver while it freezes: the warning to step aside.
      const quiver = tr.state === 'freezing' ? Math.sin(now * 60 + i) * 0.04 : 0;
      q.setFromAxisAngle(up, hashNoise(i) * Math.PI);
      const k = Math.max(0.001, ice) * scale;
      shells.setMatrixAt(
        i,
        ice > 0 ? m.compose(p.set(tr.x + quiver, ground, tr.z), q, s.set(k, k, k)) : hidden,
      );
      // The resting spell: a faint frosty ring at the foot of each enchanted tree.
      const pulse = 1 + 0.08 * Math.sin(now * 2 + i);
      q.identity();
      rings.setMatrixAt(
        i,
        m.compose(p.set(tr.x, ground + 0.02, tr.z), q, s.set(pulse * scale, 1, pulse * scale)),
      );
    });
    shells.instanceMatrix.needsUpdate = true;
    rings.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < maxNeedles; i++) {
      const n = spell.needles[i];
      if (!n) {
        needles.setMatrixAt(i, hidden);
        continue;
      }
      const ground = heightAt(ctx.world, n.x, n.z);
      q.setFromAxisAngle(up, -Math.atan2(n.dz, n.dx));
      needles.setMatrixAt(i, m.compose(p.set(n.x, ground + NEEDLE_Y, n.z), q, s.set(1, 1, 1)));
    }
    needles.instanceMatrix.needsUpdate = true;
  });

  view.addIndicator({ id: 'trukdis-11:hit', text: () => t('hud.needleHit'), visible: hitNotice });
}

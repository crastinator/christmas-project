import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { FIR_SCALE, groundHeight } from '../../render/levelView';
import type { RuleContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { smoothstep } from '../../world/shared';
import { FLASH, WRONG_PAUSE, type Grove, type Simon } from './logic';

/** One colour per tree, told apart by colour as well as by place. */
const COLOURS = [0xff4040, 0xffc832, 0x4aa8ff, 0xc060ff] as const;
const WRONG = 0xff2020;
const colourOf = (i: number): number => COLOURS[i % COLOURS.length] ?? WRONG;
const BULBS = 9;
/** Fir_A, Fir_B, Fir_C of art/blender/kit.py: lowest tier radius, its height and the tip height. */
const FIRS = [
  { r: 0.95, base: 0.3, top: 2.4 },
  { r: 1.2, base: 0.3, top: 3.0 },
  { r: 0.7, base: 0.2, top: 1.4 },
] as const;
const DIM = 0.7;
const WALL_H = 1.5;
/** Seconds the barrier takes to melt away once the trees open it. */
const MELT = 1;
const OPEN_NOTICE = 3;

export function setupGroveView(ctx: RuleContext, grove: Grove, simon: Simon): void {
  const view = ctx.view;
  if (!view) return;
  const bulbGeo = new THREE.IcosahedronGeometry(0.11, 1);
  const bulbMats = grove.trees.map(
    (_, i) =>
      new THREE.MeshStandardMaterial({
        color: colourOf(i),
        emissive: colourOf(i),
        emissiveIntensity: DIM,
        roughness: 0.3,
      }),
  );
  const bulbs = grove.trees.map((tree, i) => {
    const mat = bulbMats[i];
    const mesh = new THREE.InstancedMesh(bulbGeo, mat, BULBS);
    mesh.name = `Enchanted_Tree_Lights_${i}`;
    const spawn = ctx.world.trees[tree.index];
    const fir = FIRS[spawn?.variant ?? 0];
    const scale = (spawn?.scale ?? 1) * FIR_SCALE;
    const ground = groundHeight(ctx.world, tree.x, tree.z);
    const m = new THREE.Matrix4();
    for (let k = 0; k < BULBS; k++) {
      // A spiral of lights just outside the cone, from the lowest tier up to near the tip.
      const h = fir.base + (fir.top - fir.base) * (0.1 + 0.75 * (k / (BULBS - 1)));
      const a = k * 2.4;
      const r = fir.r * (1 - (h - fir.base) / (fir.top - fir.base)) * scale + 0.08;
      m.makeTranslation(tree.x + Math.cos(a) * r, ground + h * scale, tree.z + Math.sin(a) * r);
      mesh.setMatrixAt(k, m);
    }
    view.addToWorld(mesh);
    return mesh;
  });

  const { barrier } = grove;
  const wallGeo = new THREE.CylinderGeometry(barrier.r, barrier.r, WALL_H, 24, 1, true).translate(
    0,
    WALL_H / 2,
    0,
  );
  const wallMat = new THREE.MeshBasicMaterial({
    color: 0x6cff8a,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.name = 'Enchanted_Barrier';
  wall.position.set(barrier.x, heightAt(ctx.world, barrier.x, barrier.z) + 0.02, barrier.z);
  view.addToWorld(wall);
  ctx.own(() => {
    bulbGeo.dispose();
    for (const m of bulbMats) m.dispose();
    for (const b of bulbs) b.dispose();
    wallGeo.dispose();
    wallMat.dispose();
  });

  const wrongColour = new THREE.Color(WRONG);
  let openedAt = -Infinity;
  view.onFrame((alpha) => {
    const now = ctx.clock.time + alpha * DT;
    if (simon.phase === 'open' && openedAt === -Infinity) openedAt = ctx.clock.time;
    const flash = simon.flash;
    const flashing = flash && ctx.clock.tick - flash.at < FLASH ? flash : null;
    const wrong = simon.phase === 'wrong' && simon.t < WRONG_PAUSE / 2;
    bulbMats.forEach((mat, i) => {
      const own = colourOf(i);
      let glow = DIM;
      if (simon.lit === i || (flashing?.tree === i && flashing.right)) glow = 2.4;
      if (wrong) glow = Math.sin(now * 25) > 0 ? 2 : 0.2;
      if (simon.phase === 'open') glow = 0.9 + 0.6 * Math.sin(now * 6 + i * 1.7);
      mat.emissive.set(wrong ? wrongColour : own);
      mat.emissiveIntensity = glow;
    });
    const melt = smoothstep(0, MELT, now - openedAt);
    wall.visible = melt < 1;
    wall.scale.set(1 - 0.5 * melt, 1 - melt, 1 - 0.5 * melt);
    wallMat.opacity = (0.3 + 0.1 * Math.sin(now * 3)) * (1 - melt);
  });

  const phaseIs =
    (...phases: Simon['phase'][]) =>
    () =>
      phases.includes(simon.phase);
  view.addIndicator({
    id: 'trukdis-15:watch',
    text: () => t('hud.groveWatch', { n: simon.length }),
    visible: phaseIs('show', 'next'),
  });
  view.addIndicator({
    id: 'trukdis-15:repeat',
    text: () => t('hud.groveRepeat', { n: simon.entered, total: simon.length }),
    visible: phaseIs('input'),
  });
  view.addIndicator({
    id: 'trukdis-15:wrong',
    text: () => t('hud.groveWrong'),
    visible: phaseIs('wrong'),
  });
  view.addIndicator({
    id: 'trukdis-15:open',
    text: () => t('hud.groveOpen'),
    visible: () => simon.phase === 'open' && ctx.clock.time - openedAt < OPEN_NOTICE,
  });
}

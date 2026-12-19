import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import type { RuleContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { smoothstep } from '../../world/shared';
import { FALL_TICKS, LETTER_LIFE, LETTER_RADIUS, WORD, type Glyph, type Laughter } from './logic';

/** Letter size in metres: tall enough to read from the isometric camera. */
const H = 1.1;
const W = 0.7;
const BAR = 0.2;
const DEPTH = 0.22;
const DROP_Y = 9;
/** Seconds a letter takes to sink into the snow when its time is up. */
const SINK = 0.5;
const LAUGH_NOTICE = 2.5;
const HIT_NOTICE = 1;
const MAX_LETTERS = 64;

function bar(w: number, h: number, x: number, y: number, rotZ = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, DEPTH);
  if (rotZ) g.rotateZ(rotZ);
  return g.translate(x, y, 0);
}

/** Block letters standing on y = 0, centred on x = 0. */
function glyphGeometry(glyph: Glyph): THREE.BufferGeometry {
  const half = (W - BAR) / 2;
  const parts =
    glyph === 'C'
      ? [bar(BAR, H, -half, H / 2), bar(W, BAR, 0, H - BAR / 2), bar(W, BAR, 0, BAR / 2)]
      : glyph === 'H'
        ? [bar(BAR, H, -half, H / 2), bar(BAR, H, half, H / 2), bar(W, BAR, 0, H / 2)]
        : (() => {
            const lean = Math.atan2(half, H);
            const len = Math.hypot(half, H) + BAR / 2;
            return [
              bar(BAR, len, -half / 2, H / 2, -lean),
              bar(BAR, len, half / 2, H / 2, lean),
              bar(W * 0.6, BAR, 0, H * 0.38),
            ];
          })();
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

export function setupLaughView(ctx: RuleContext, laughter: Laughter, hitAt: () => number): void {
  const view = ctx.view;
  if (!view) return;
  const mat = new THREE.MeshStandardMaterial({
    color: 0x5fa83a,
    emissive: 0x2f6b1a,
    emissiveIntensity: 0.6,
    roughness: 0.6,
    flatShading: true,
  });
  const shadowGeo = new THREE.CircleGeometry(LETTER_RADIUS * 1.4, 20).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0b1a10,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const meshes = new Map<Glyph, THREE.InstancedMesh>();
  for (const glyph of WORD) {
    const mesh = new THREE.InstancedMesh(glyphGeometry(glyph), mat, MAX_LETTERS);
    mesh.name = `Grinch_Letter_${glyph}`;
    mesh.frustumCulled = false;
    meshes.set(glyph, mesh);
    view.addToWorld(mesh);
  }
  const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_LETTERS);
  shadows.frustumCulled = false;
  view.addToWorld(shadows);
  ctx.own(() => {
    for (const mesh of meshes.values()) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    mat.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    shadows.dispose();
  });

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const counts = new Map<Glyph, number>();
  // Letters turn to the camera so the word reads from wherever it is turned (a frame late is fine).
  let face = Math.PI / 4;
  const look = new THREE.Vector3();
  shadows.onBeforeRender = (_r, _s, camera) => {
    camera.getWorldDirection(look);
    face = Math.atan2(-look.x, -look.z);
  };

  view.onFrame((alpha) => {
    for (const g of WORD) counts.set(g, 0);
    let shadowCount = 0;
    q.setFromAxisAngle(up, face);
    for (const l of laughter.letters) {
      const mesh = meshes.get(l.glyph);
      const n = counts.get(l.glyph) ?? 0;
      if (!mesh || n >= MAX_LETTERS) continue;
      const ground = heightAt(ctx.world, l.x, l.z);
      let y: number;
      if (l.fall > 0) {
        const k = Math.min(1, (FALL_TICKS - l.fall + alpha) / FALL_TICKS);
        y = ground + DROP_Y * (1 - k * k);
        const grow = 0.3 + 0.7 * k;
        shadows.setMatrixAt(
          shadowCount++,
          m.compose(p.set(l.x, ground + 0.02, l.z), q.identity(), s.set(grow, 1, grow)),
        );
        q.setFromAxisAngle(up, face);
      } else {
        y = ground - H * smoothstep(LETTER_LIFE * DT - SINK, LETTER_LIFE * DT, l.age * DT);
      }
      mesh.setMatrixAt(n, m.compose(p.set(l.x, y, l.z), q, s.set(1, 1, 1)));
      counts.set(l.glyph, n + 1);
    }
    for (const [g, mesh] of meshes) {
      mesh.count = counts.get(g) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    shadows.count = shadowCount;
    shadows.instanceMatrix.needsUpdate = true;
  });

  const since = (tick: number) => (ctx.clock.tick - tick) * DT;
  view.addIndicator({
    id: 'trukdis-14:laugh',
    text: () => t('hud.grinchLaugh'),
    visible: () => since(laughter.laughedAt) < LAUGH_NOTICE,
  });
  view.addIndicator({
    id: 'trukdis-14:hit',
    text: () => t('hud.letterHit'),
    visible: () => since(hitAt()) < HIT_NOTICE,
  });
}

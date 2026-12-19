import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { hashNoise as noise } from '../../render/noise';
import type { RuleContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { smoothstep } from '../../world/shared';
import { MAX_MOUNDS, MOUND_RADIUS, type Mound } from './logic';

/** What the rule shares with its view. */
export interface BlizzardSource {
  /** 0 calm .. 1 full storm. */
  level(): number;
  mounds(): readonly Mound[];
}

const RISE = 0.8;
const SINK = 1.2;
const FLAKES = 1100;
/** Box of flying snow around the elf (metres). */
const SPAN = 14;
const HEIGHT = 6;
const WIND_X = 5.5;
const WIND_Z = 2.5;
const FALL = 2.2;

/** A lumpy drift: a squashed sphere with its vertices pushed in and out. */
function moundGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const bump = 0.88 + 0.24 * noise(Math.round(v.x * 50) * 3 + Math.round(v.z * 50) * 7);
    // Everything below the ground line is folded up, so the drift sits flat on the snow.
    pos.setXYZ(i, v.x * bump, Math.max(0, v.y) * 0.55 * bump, v.z * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

export function setupBlizzardView(ctx: RuleContext, src: BlizzardSource): void {
  const view = ctx.view;
  if (!view) return;
  const root = new THREE.Group();
  root.name = 'Blizzard';
  view.addToWorld(root);
  const geo = moundGeometry();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.95 });
  const flakeGeo = new THREE.BufferGeometry();
  const flakeMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 3.5,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  ctx.own(() => {
    geo.dispose();
    mat.dispose();
    flakeGeo.dispose();
    flakeMat.dispose();
  });

  // One mesh per slot; it keeps standing while it sinks after the rule removed its mound.
  const meshes = Array.from({ length: MAX_MOUNDS }, () => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  });
  const shown: ({ born: number; gone: number } | null)[] = meshes.map(() => null);

  const seeds = new Float32Array(FLAKES * 3);
  for (let i = 0; i < FLAKES; i++) {
    seeds[i * 3] = noise(i * 3 + 1);
    seeds[i * 3 + 1] = noise(i * 3 + 2);
    seeds[i * 3 + 2] = noise(i * 3 + 3);
  }
  const flakePos = new Float32Array(FLAKES * 3);
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  const flakes = new THREE.Points(flakeGeo, flakeMat);
  flakes.frustumCulled = false;
  flakes.visible = false;
  root.add(flakes);

  view.onFrame((alpha) => {
    const now = ctx.clock.time + alpha * DT;
    const live = new Map(src.mounds().map((m) => [m.slot, m]));
    meshes.forEach((mesh, slot) => {
      const m = live.get(slot);
      let s = shown[slot];
      if (m && (!s || s.born !== m.born)) {
        s = shown[slot] = { born: m.born, gone: Infinity };
        mesh.position.set(m.x, heightAt(ctx.world, m.x, m.z) - 0.02, m.z);
        mesh.rotation.y = noise(m.tile) * Math.PI * 2;
      }
      if (!m && s && s.gone === Infinity) s.gone = now;
      if (!s) return;
      const up = smoothstep(0, RISE, now - s.born);
      const down = 1 - smoothstep(0, SINK, now - s.gone);
      const k = Math.min(up, down);
      if (k <= 0 && s.gone !== Infinity) {
        shown[slot] = null;
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      const r = MOUND_RADIUS * 1.15;
      mesh.scale.set(r * (0.6 + 0.4 * k), r * k, r * (0.6 + 0.4 * k));
    });

    const level = src.level();
    flakes.visible = level > 0;
    if (level <= 0) return;
    flakeMat.opacity = 0.85 * level;
    const cx = ctx.player.x;
    const cz = ctx.player.z;
    const ground = heightAt(ctx.world, cx, cz);
    for (let i = 0; i < FLAKES; i++) {
      const a = seeds[i * 3] ?? 0;
      const b = seeds[i * 3 + 1] ?? 0;
      const c = seeds[i * 3 + 2] ?? 0;
      const speed = 0.7 + 0.6 * c;
      // Each flake wraps around a box that follows the elf, so the storm is everywhere he goes.
      const x = (((a * SPAN + now * WIND_X * speed - cx) % SPAN) + SPAN) % SPAN;
      const z = (((b * SPAN + now * WIND_Z * speed - cz) % SPAN) + SPAN) % SPAN;
      const y = (((c * HEIGHT - now * FALL * speed) % HEIGHT) + HEIGHT) % HEIGHT;
      flakePos[i * 3] = cx + x - SPAN / 2;
      flakePos[i * 3 + 1] = ground + y;
      flakePos[i * 3 + 2] = cz + z - SPAN / 2;
    }
    flakeGeo.getAttribute('position').needsUpdate = true;
  });

  view.addIndicator({
    id: 'trukdis-08:blizzard',
    text: () => t('hud.blizzard'),
    visible: () => src.level() > 0,
  });
}

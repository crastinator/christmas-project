import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { groundHeight } from '../../render/levelView';
import type { RuleContext } from '../../rules/rule';
import type { Point } from '../../world/types';
import { type Dog, MAX_LAG } from './logic';

const MAX_PRINTS = 96;
/** Within this lag (m) the HUD warns that the dog is right behind. */
const CLOSE = MAX_LAG / 2;
const GRAB_NOTICE = 2;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

/** A shaggy brown dog facing +z, standing on y = 0 (legs apart). */
function dogParts() {
  return {
    body: merged([
      box(0.32, 0.3, 0.66, 0, 0.42, 0),
      box(0.28, 0.28, 0.26, 0, 0.62, 0.36),
      box(0.16, 0.12, 0.16, 0, 0.56, 0.54),
      box(0.07, 0.16, 0.05, -0.1, 0.8, 0.3).rotateZ(0.2),
      box(0.07, 0.16, 0.05, 0.1, 0.8, 0.3).rotateZ(-0.2),
      box(0.06, 0.06, 0.28, 0, 0.56, -0.42).rotateX(-0.6),
    ]),
    nose: box(0.07, 0.06, 0.04, 0, 0.6, 0.63),
    leg: box(0.08, 0.3, 0.08, 0, -0.15, 0),
  };
}

/** The elf's boot: a red sole and shaft with a white fur cuff. */
function bootGeometry(): { boot: THREE.BufferGeometry; cuff: THREE.BufferGeometry } {
  return {
    boot: merged([box(0.13, 0.1, 0.26, 0, 0.05, 0.04), box(0.13, 0.18, 0.13, 0, 0.18, -0.03)]),
    cuff: box(0.16, 0.06, 0.16, 0, 0.29, -0.03),
  };
}

export function setupDogView(ctx: RuleContext, dog: Dog, grabbedAt: () => number): void {
  const view = ctx.view;
  if (!view) return;
  const fur = new THREE.MeshStandardMaterial({
    color: 0x7a5434,
    roughness: 0.9,
    flatShading: true,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d1612, roughness: 0.6 });
  const red = new THREE.MeshStandardMaterial({ color: 0xa3262a, roughness: 0.7 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.95 });
  const printMat = new THREE.MeshBasicMaterial({
    color: 0x4c5a70,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const parts = dogParts();
  const bootGeo = bootGeometry();
  const printGeo = new THREE.CircleGeometry(0.07, 10).scale(1, 1.7, 1).rotateX(-Math.PI / 2);

  const root = new THREE.Group();
  root.name = 'Grinch_Dog';
  root.visible = false;
  const body = new THREE.Mesh(parts.body, fur);
  const nose = new THREE.Mesh(parts.nose, dark);
  const legs = [-1, 1].flatMap((side) =>
    [0.22, -0.22].map((z) => {
      const leg = new THREE.Mesh(parts.leg, fur);
      leg.position.set(side * 0.1, 0.3, z);
      return leg;
    }),
  );
  const torso = new THREE.Group();
  torso.add(body, nose, ...legs);
  root.add(torso);

  const boot = new THREE.Group();
  boot.name = 'Grinch_Dog_Boot';
  boot.add(new THREE.Mesh(bootGeo.boot, red), new THREE.Mesh(bootGeo.cuff, white));
  boot.visible = false;
  const prints = new THREE.InstancedMesh(printGeo, printMat, MAX_PRINTS);
  prints.name = 'Elf_Footprints';
  prints.frustumCulled = false;
  prints.count = 0;
  view.addToWorld(root);
  view.addToWorld(boot);
  view.addToWorld(prints);
  ctx.own(() => {
    for (const g of [parts.body, parts.nose, parts.leg, bootGeo.boot, bootGeo.cuff, printGeo]) {
      g.dispose();
    }
    for (const m of [fur, dark, red, white, printMat]) m.dispose();
    prints.dispose();
  });

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const prev = { x: 0, z: 0 };
  let walked = 0;
  let face = 0;

  view.onFrame(() => {
    const ground = (x: number, z: number) => groundHeight(ctx.world, x, z);
    const shown = dog.state !== 'away';
    root.visible = shown;
    if (shown) {
      const moved = Math.hypot(dog.x - prev.x, dog.z - prev.z);
      if (moved > 1e-4 && moved < 1) face = Math.atan2(dog.x - prev.x, dog.z - prev.z);
      else if (moved < 1e-4) face = Math.atan2(ctx.player.x - dog.x, ctx.player.z - dog.z);
      walked += moved < 1 ? moved : 0;
      prev.x = dog.x;
      prev.z = dog.z;
      root.position.set(dog.x, ground(dog.x, dog.z), dog.z);
      root.rotation.y = face;
      const sitting = dog.state === 'waiting' || dog.state === 'calm';
      torso.rotation.x = sitting ? -0.45 : 0;
      torso.position.y = sitting ? -0.1 : 0;
      const swing = moved > 1e-4 ? Math.sin(walked * 9) * 0.6 : 0;
      legs.forEach((leg, i) => (leg.rotation.x = i % 3 === 0 ? swing : -swing));
    }

    boot.visible = dog.state === 'stealing' || dog.boot !== null;
    if (dog.boot) {
      boot.position.set(dog.boot.x + 0.45, ground(dog.boot.x, dog.boot.z) + 0.01, dog.boot.z);
      boot.rotation.set(0, 0.6, Math.PI / 2 - 0.2);
    } else if (dog.state === 'stealing') {
      // In the dog's mouth.
      boot.position.set(
        dog.x + Math.sin(face) * 0.62,
        ground(dog.x, dog.z) + 0.38,
        dog.z + Math.cos(face) * 0.62,
      );
      boot.rotation.set(0, face + Math.PI / 2, 0);
    }

    let n = 0;
    let from: Point = dog;
    for (const print of dog.trail) {
      if (n >= MAX_PRINTS) break;
      const a = Math.atan2(print.x - from.x, print.z - from.z);
      const side = n % 2 === 0 ? 0.09 : -0.09;
      const x = print.x + Math.cos(a) * side;
      const z = print.z - Math.sin(a) * side;
      q.setFromAxisAngle(up, a);
      prints.setMatrixAt(n++, m.compose(p.set(x, ground(x, z) + 0.015, z), q, s));
      from = print;
    }
    prints.count = n;
    prints.instanceMatrix.needsUpdate = true;
  });

  view.addIndicator({
    id: 'trukdis-18:close',
    text: () => t('hud.dogClose'),
    visible: () => dog.state === 'following' && dog.lag(ctx.player) < CLOSE,
  });
  view.addIndicator({
    id: 'trukdis-18:bootless',
    text: () => t('hud.bootless'),
    visible: () => dog.bootless && (ctx.clock.tick - grabbedAt()) * DT >= GRAB_NOTICE,
  });
  view.addIndicator({
    id: 'trukdis-18:grabbed',
    text: () => t('hud.bootGrabbed'),
    visible: () => (ctx.clock.tick - grabbedAt()) * DT < GRAB_NOTICE,
  });
}

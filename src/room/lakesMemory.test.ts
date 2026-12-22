import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, expect, it } from 'vitest';
import { M } from '../cutscene/memoryLakes';
import { Kit } from '../render/kit';
import { LakesMemory } from './lakesMemory';
import { OldGlobe } from './oldGlobe';

let kit: Kit;

beforeAll(async () => {
  const file = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  kit = new Kit(await loader.parseAsync(new Uint8Array(file).buffer, ''));
});

function staged() {
  const room = new THREE.Scene();
  const oldGlobe = new OldGlobe(kit);
  room.add(oldGlobe.root);
  const stage = new LakesMemory({ scene: room, kit, oldGlobe });
  return { room, oldGlobe, stage };
}

const named = (root: THREE.Object3D, name: string): THREE.Object3D => {
  const o = root.getObjectByName(name);
  if (!o) throw new Error(`no ${name}`);
  return o;
};

it('Santa leans to the desk for the knob, and his sleeve keeps about its length', () => {
  const { room, stage } = staged();
  const santa = named(room, 'Santa');
  const arm = named(room, 'Santa_Arm').parent;
  const up = new THREE.Vector3();
  const upright = (t: number) => {
    stage.update(t);
    return up.set(0, 1, 0).applyQuaternion(santa.quaternion).z;
  };
  // The desk is towards -z.
  expect(upright(M.pull)).toBeLessThan(-0.1);
  expect(upright(M.pull)).toBeLessThan(upright(M.pulled));
  for (let t: number = M.present; t < M.end; t += 0.05) {
    stage.update(t);
    expect(arm?.scale.y, `at ${t.toFixed(2)} s`).toBeGreaterThan(0.75);
    expect(arm?.scale.y, `at ${t.toFixed(2)} s`).toBeLessThan(1.1);
  }
});

it('the light goes back from the drawer to the old globe without a jump', () => {
  const { room, oldGlobe, stage } = staged();
  const light = oldGlobe.root.children.find((o) => o instanceof THREE.PointLight);
  if (!light) throw new Error('no light');
  const letters = new THREE.Vector3(0, 0, 0.05);
  // What reaches the letters under the globe, roughly as the shader has it.
  const lit = (t: number) => {
    stage.update(t);
    room.updateMatrixWorld(true);
    return light.intensity / Math.max(0.05, light.position.distanceTo(letters)) ** 1.6;
  };
  let before = lit(M.leave);
  const peak = 0.22 / 0.05 ** 1.6;
  for (let t: number = M.leave + 1 / 60; t < M.end; t += 1 / 60) {
    const now = lit(t);
    expect(Math.abs(now - before), `at ${t.toFixed(2)} s`).toBeLessThan(peak * 0.05);
    before = now;
  }
});

it("the star's pool of light lies above all the snow it falls on", () => {
  const { stage } = staged();
  const past = stage.places[0]?.scene;
  past?.updateMatrixWorld(true);
  let pool: THREE.Mesh | undefined;
  let valley: THREE.Mesh | undefined;
  past?.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.geometry instanceof THREE.PlaneGeometry && o.geometry.parameters.width === 170)
      valley = o;
    if (o.geometry instanceof THREE.CircleGeometry && o.geometry.parameters.radius === 10) pool = o;
  });
  if (!pool || !valley) throw new Error('no pool or valley');
  const light = pool.getWorldPosition(new THREE.Vector3());
  const at = valley.geometry.getAttribute('position');
  const v = new THREE.Vector3();
  let top = -Infinity;
  for (let i = 0; i < at.count; i++) {
    valley.localToWorld(v.fromBufferAttribute(at, i));
    if (Math.hypot(v.x - light.x, v.z - light.z) < 12) top = Math.max(top, v.y);
  }
  expect(light.y - top).toBeGreaterThan(0.05);
});

import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { expect, it } from 'vitest';
import { F } from '../cutscene/finale';
import { Kit } from '../render/kit';
import { FinaleStage } from './finaleStage';
import { OldGlobe } from './oldGlobe';

it("the star's light leaves the sill before the scene ends", async () => {
  const file = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const kit = new Kit(await loader.parseAsync(new Uint8Array(file).buffer, ''));
  const scene = new THREE.Scene();
  const oldGlobe = new OldGlobe(kit);
  scene.add(oldGlobe.root);
  const night = { starPlace: new THREE.Vector3(0, 3, -13), show: () => undefined };
  const stage = new FinaleStage({ scene, kit, oldGlobe, night });
  const light = oldGlobe.root.children.find((o) => o instanceof THREE.PointLight);
  stage.update(F.home);
  expect(light?.intensity).toBeCloseTo(2.2);
  stage.update(F.end);
  expect(light?.intensity).toBeCloseTo(0);
});

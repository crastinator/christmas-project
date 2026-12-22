import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, expect, it, vi } from 'vitest';
import { createRng } from '../core/rng';
import { B, MEMORY_III } from '../cutscene/memoryBridges';
import { CutscenePlayer } from '../cutscene/timeline';
import { Kit } from '../render/kit';
import { BridgesMemory } from './bridgesMemory';
import { LetterFlight, rock } from './letterFlight';
import { OldGlobe } from './oldGlobe';

// The map is drawn on a canvas, which Node does not have.
vi.mock('./santaMap', async (original) => ({
  ...(await original<typeof import('./santaMap')>()),
  santaMap: () => new THREE.Group(),
}));

let kit: Kit;

beforeAll(async () => {
  const file = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  kit = new Kit(await loader.parseAsync(new Uint8Array(file).buffer, ''));
});

it('the rock pillars have no crack down their side', () => {
  const stone = rock(createRng(1), 0, 0, 0, 1.5)[0]?.geometry;
  if (!(stone instanceof THREE.CylinderGeometry)) throw new Error('no pillar');
  const { radialSegments, heightSegments } = stone.parameters;
  const at = stone.getAttribute('position');
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let row = 0; row <= heightSegments; row++) {
    const first = row * (radialSegments + 1);
    a.fromBufferAttribute(at, first);
    b.fromBufferAttribute(at, first + radialSegments);
    expect(a.distanceTo(b)).toBeLessThan(0.001);
  }
});

it('the fallen bridge holds on to its rock and hangs over the abyss, not into the rock', () => {
  const clone = vi.spyOn(kit, 'clone');
  new LetterFlight(kit, false);
  const placed = clone.mock.calls.findIndex(([name]) => name === 'Bridge_Broken');
  const bridge = clone.mock.results[placed]?.value as THREE.Group | undefined;
  clone.mockRestore();
  if (!bridge) throw new Error('no fallen bridge');
  const copy = kit.clone('Bridge_Broken');
  copy.position.copy(bridge.position);
  copy.quaternion.copy(bridge.quaternion);
  copy.updateMatrixWorld(true);
  // The lowest point is the end of a torn rope.
  const lowest = new THREE.Vector3(0, Infinity, 0);
  const v = new THREE.Vector3();
  copy.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const at = (o.geometry as THREE.BufferGeometry).getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      o.localToWorld(v.fromBufferAttribute(at, i));
      if (v.y < lowest.y) lowest.copy(v);
    }
  });
  const rock = { x: -5.6, radius: 1.8 };
  expect(bridge.position.x - rock.x).toBeLessThan(rock.radius);
  expect(lowest.x).toBeGreaterThan(rock.x + rock.radius);
});

it('ends on the old globe, with Santa and the corner that then disappear out of the picture', () => {
  const room = new THREE.Scene();
  const oldGlobe = new OldGlobe(kit);
  room.add(oldGlobe.root);
  const stage = new BridgesMemory({ scene: room, kit, oldGlobe, reducedMotion: false });
  stage.update(B.end - 0.01);
  room.updateMatrixWorld(true);
  const gone = ['Santa', 'Santa_Arm', 'Letter_Corner'].map((name) => {
    const o = room.getObjectByName(name);
    if (!o) throw new Error(`no ${name}`);
    const points: THREE.Vector3[] = [];
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      const at = (m.geometry as THREE.BufferGeometry).getAttribute('position');
      for (let i = 0; i < at.count; i++) {
        points.push(m.localToWorld(new THREE.Vector3().fromBufferAttribute(at, i)));
      }
    });
    return { name, points };
  });
  for (const aspect of [21 / 9, 915 / 412, 16 / 9, 4 / 3, 1, 412 / 915]) {
    const player = new CutscenePlayer(MEMORY_III);
    player.seek(B.end - 0.01);
    const shot = player.camera(aspect, {
      position: new THREE.Vector3(),
      target: new THREE.Vector3(),
      fov: 50,
    });
    const camera = new THREE.PerspectiveCamera(shot.fov, aspect, 0.01, 50);
    camera.position.copy(shot.position);
    camera.lookAt(shot.target);
    camera.updateMatrixWorld(true);
    const seen = new THREE.Frustum().setFromProjectionMatrix(
      camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse),
    );
    for (const { name, points } of gone) {
      expect(
        points.some((p) => seen.containsPoint(p)),
        `${name} at ${aspect.toFixed(2)}`,
      ).toBe(false);
    }
  }
});

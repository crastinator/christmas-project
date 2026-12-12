import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { solveGoal, waitForShake } from '../debug/autoplay';
import { Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';
import { CaveView } from './caveView';
import { Kit } from './kit';

let kit: Kit;

beforeAll(async () => {
  const glb = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const buffer = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  kit = new Kit(await loader.parseAsync(buffer, ''));
});

function cave(seed = 4): { sim: Simulation; view: CaveView } {
  const sim = new Simulation({ seed, globeIndex: 4, rules: [] });
  return { sim, view: new CaveView(sim, kit) };
}

function named(root: THREE.Object3D, name: string): THREE.Object3D {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`no ${name}`);
  return found;
}

function instanced(root: THREE.Object3D, name: string): THREE.InstancedMesh {
  const found = named(root, name);
  if (!(found instanceof THREE.InstancedMesh)) throw new Error(`${name} is not instanced`);
  return found as THREE.InstancedMesh;
}

describe('the cave view', () => {
  it("draws the Grinch's prints facing up, left and right in turn", () => {
    for (const seed of [4, 9, 12]) {
      const { sim, view } = cave(seed);
      const prints = instanced(view.root, 'Grinch_Prints');
      expect(prints.count).toBeGreaterThan(3);
      const pos = prints.geometry.getAttribute('position');
      const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < pos.count; i += 3) {
        a.fromBufferAttribute(pos, i);
        b.fromBufferAttribute(pos, i + 1);
        c.fromBufferAttribute(pos, i + 2);
        const up = b.sub(a).cross(c.sub(a)).y;
        if (Math.abs(up) > 1e-9) expect(up, `seed ${seed}, triangle ${i / 3}`).toBeGreaterThan(0);
      }
      const { grid } = sim.world;
      const m = new THREE.Matrix4();
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const sides: number[] = [];
      for (let k = 0; k < prints.count; k++) {
        prints.getMatrixAt(k, m);
        m.decompose(p, q, new THREE.Vector3());
        const yaw = e.setFromQuaternion(q, 'YXZ').y;
        const t = grid.pos(grid.worldToIndex(p.x, p.z));
        const centre = grid.tileCenter(t.x, t.z);
        sides.push(Math.sign((p.x - centre.x) * Math.cos(yaw) - (p.z - centre.z) * Math.sin(yaw)));
      }
      for (let k = 1; k < sides.length; k++) {
        expect(sides[k], `seed ${seed}, print ${k}`).toBe(-(sides[k - 1] ?? 0));
      }
    }
  });

  it('shows a snow slab that already lies when the view is made, from its model', () => {
    const sim = new Simulation({ seed: 4, globeIndex: 4, rules: [] });
    solveGoal(sim, 'lantern');
    waitForShake(sim);
    sim.shake.force('snow-slab');
    for (let t = 0; t < 120 && sim.shake.phase !== 'idle'; t++) sim.tick({ moveX: 0, moveZ: 0 });
    expect(sim.shake.lastEvent).toBe('snow-slab');
    const view = new CaveView(sim, kit);
    const shown: THREE.Object3D[] = [];
    view.root.traverse((o) => {
      if (o.name === 'Snow_Slab' && o.visible) shown.push(o);
    });
    expect(shown.length).toBe(1);
    let meshes = 0;
    shown[0]?.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes++;
    });
    expect(meshes).toBeGreaterThan(0);
  });

  it('lets the lit lantern flame show through its glass', () => {
    const { view } = cave();
    const glass = named(view.root, 'Big_Lantern_Glass');
    const materials: THREE.Material[] = [];
    glass.traverse((o) => {
      if (o instanceof THREE.Mesh) materials.push(o.material as THREE.Material);
    });
    expect(materials.length).toBeGreaterThan(0);
    for (const m of materials) {
      expect(m.transparent).toBe(true);
      expect(m.opacity).toBeLessThan(0.7);
      expect(m.depthWrite).toBe(false);
    }
  });

  it('never hides an elf standing in the opened cave mouth behind its dark', () => {
    for (const seed of [4, 9, 12]) {
      const { sim, view } = cave(seed);
      const s = sim.world.cave;
      if (!s) throw new Error('no cave');
      const dark = named(view.root, 'Cave_Mouth_Dark');
      const t = sim.world.grid.pos(s.curtain[0] ?? 0);
      const c = sim.world.grid.tileCenter(t.x, t.z);
      view.root.updateMatrixWorld(true);
      const elf = new THREE.Vector3(c.x, s.floor + 0.8, c.z);
      // Seen from out on the ledge, from the front and from either side.
      for (const side of [-1, 0, 1]) {
        const eye = new THREE.Vector3(
          c.x - s.inX * 3 + s.inZ * side * 2,
          s.floor + 2.5,
          c.z - s.inZ * 3 - s.inX * side * 2,
        );
        const dir = elf.clone().sub(eye);
        const far = dir.length();
        const hits = new THREE.Raycaster(eye, dir.normalize(), 0, far).intersectObject(dark);
        expect(hits.length, `seed ${seed}, side ${side}`).toBe(0);
      }
    }
  });

  it('swaps to the hall under a fully black veil, even on a long frame', () => {
    const { sim, view } = cave();
    const s = sim.world.cave;
    if (!s) throw new Error('no cave');
    solveGoal(sim, 'lantern');
    sim.teleport(s.table.x + 1, s.table.z);
    view.advance(0.24);
    expect(view.inside).toBe(false);
    // One 0.25 s frame (the loop's longest) takes it past the middle: the swap frame is black.
    view.advance(0.25);
    expect(view.inside).toBe(true);
    expect(view.veil).toBe(1);
    view.advance(0.1);
    expect(view.veil).toBeLessThan(1);
  });

  it('fragile ice cracks under the elf, is gone once broken and freezes over again', () => {
    const { sim, view } = cave(4);
    const { grid } = sim.world;
    const tiles = grid.indices((i) => grid.has(i, TileFlag.Fragile));
    expect(tiles.length).toBeGreaterThan(0);
    const ice = instanced(view.root, 'Cave_Fragile_Ice');
    const cracks = instanced(view.root, 'Cave_Fragile_Crack');
    const frame = (): void => {
      view.advance(1 / 60);
      view.update(1 / 60, false);
    };
    frame();
    expect(ice.count).toBe(tiles.length);
    expect(cracks.count).toBe(0);
    const tile = tiles[0] ?? -1;
    const at = grid.tileCenter(grid.pos(tile).x, grid.pos(tile).z);
    sim.teleport(at.x, at.z);
    const idle = { moveX: 0, moveZ: 0 };
    for (let t = 0; t < 600 && sim.fragile.stage(tile) !== 'cracked'; t++) sim.tick(idle);
    frame();
    expect(cracks.count).toBe(1);
    for (let t = 0; t < 600 && sim.fragile.stage(tile) !== 'broken'; t++) sim.tick(idle);
    sim.advance(60, idle);
    frame();
    expect(ice.count).toBe(tiles.length - 1);
    for (let t = 0; t < 6000 && sim.fragile.stage(tile) !== null; t++) sim.tick(idle);
    frame();
    expect(ice.count).toBe(tiles.length);
    expect(cracks.count).toBe(0);
  });
});

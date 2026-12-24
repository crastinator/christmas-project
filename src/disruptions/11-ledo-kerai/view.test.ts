import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, expect, it, vi } from 'vitest';
import { DT } from '../../core/loop';
import type * as KitModule from '../../render/kit';
import { FIR_SCALE, groundHeight } from '../../render/levelView';
import type { ViewHost } from '../../rules/rule';
import { Simulation } from '../../sim/simulation';
import { heightAt } from '../../world/height';
import { FREEZE_TICKS, NEEDLE_SPEED, NEEDLES, REST_TICKS } from './logic';
import rule from '.';

const loaded = vi.hoisted((): { kit: KitModule.Kit | null } => ({ kit: null }));
vi.mock('../../render/kit', async (original) => ({
  ...(await original<typeof KitModule>()),
  loadModels: () => Promise.resolve({ kit: loaded.kit }),
}));

beforeAll(async () => {
  const { Kit } = await vi.importActual<typeof KitModule>('../../render/kit');
  const file = readFileSync(new URL('../../../public/models/kit.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loaded.kit = new Kit(await loader.parseAsync(new Uint8Array(file).buffer, ''));
});

/** The spell on a forest where every enchanted spruce is the model `variant`, and small. */
async function enchanted(variant: 0 | 1 | 2) {
  const world = new THREE.Group();
  const frames: ((alpha: number) => void)[] = [];
  const trees: number[] = [];
  const view: ViewHost = {
    addToWorld: (o) => {
      world.add(o);
      return () => o.removeFromParent();
    },
    addIndicator: () => () => undefined,
    addButton: () => () => undefined,
    addShot: () => () => undefined,
    lowDetail: () => false,
    elf: () => null,
    hideTree: (index) => {
      trees.push(index);
      const tree = sim.world.trees[index];
      if (tree) Object.assign(tree, { variant, scale: 0.85 });
      return () => undefined;
    },
    onFrame: (fn) => {
      frames.push(fn);
      return () => undefined;
    },
  };
  const sim = new Simulation({
    seed: 12345,
    globeIndex: 1,
    rules: [rule],
    activeRules: [rule.id],
    view,
  });
  await vi.waitFor(() => {
    expect(frames.length).toBeGreaterThan(0);
  });
  const fir = loaded.kit?.instanced(`Fir_${'ABC'[variant] ?? ''}`).body;
  fir?.computeBoundingBox();
  const stands = trees.map((index) => {
    const t = sim.world.trees[index];
    if (!t || !fir?.boundingBox) throw new Error('no tree');
    const ground = groundHeight(sim.world, t.x, t.z);
    return { x: t.x, z: t.z, ground, top: ground + fir.boundingBox.max.y * FIR_SCALE * t.scale };
  });
  /** Where the instances of a mesh are, each with the tree nearest to it. */
  const placed = (name: string) => {
    for (const fn of frames) fn(1);
    const mesh = world.getObjectByName(name);
    if (!(mesh instanceof THREE.InstancedMesh)) throw new Error(`no ${name}`);
    return Array.from({ length: mesh.count }, (_, i) => {
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(i, m);
      const at = new THREE.Vector3().setFromMatrixPosition(m);
      const tree = stands.reduce((a, b) =>
        Math.hypot(b.x - at.x, b.z - at.z) < Math.hypot(a.x - at.x, a.z - at.z) ? b : a,
      );
      return { at, tree };
    });
  };
  return { sim, stands, placed };
}

it.each([0, 1, 2] as const)(
  'spruce %i glints on its boughs, not in the air above them',
  async (variant) => {
    const { sim, placed } = await enchanted(variant);
    let glints = 0;
    let highest = 0;
    for (let i = 0; i < 60; i++) {
      sim.advance(5);
      for (const { at, tree } of placed('Ice_Spell_Chips')) {
        glints++;
        expect(at.y).toBeLessThan(tree.top);
        highest = Math.max(highest, (at.y - tree.ground) / (tree.top - tree.ground));
      }
    }
    expect(glints).toBeGreaterThan(20);
    expect(highest).toBeGreaterThan(0.75);
  },
);

it.each([0, 1, 2] as const)('the needles grow out of spruce %i, below its tip', async (variant) => {
  const { sim, stands, placed } = await enchanted(variant);
  const [tree] = stands;
  if (!tree) throw new Error('no enchanted spruce');
  sim.teleport(tree.x + 1.5, tree.z);
  sim.advance(FREEZE_TICKS - 2);
  const needles = placed('Ice_Spell_Ice_Needle').filter((n) => n.tree === tree);
  expect(needles).toHaveLength(NEEDLES);
  for (const { at } of needles) {
    expect(at.y - tree.ground).toBeLessThan((tree.top - tree.ground) * 0.75);
  }
});

it('the ice bursts off a spruce that freezes again before the next frame', async () => {
  const { sim, stands, placed } = await enchanted(0);
  const [tree] = stands;
  if (!tree) throw new Error('no enchanted spruce');
  const beside = { x: tree.x + 1.5, z: tree.z };
  sim.teleport(beside.x, beside.z);
  sim.advance(FREEZE_TICKS + 1);
  sim.teleport(sim.world.spawn.x, sim.world.spawn.z);
  sim.advance(REST_TICKS - 1);
  const chips = () => placed('Ice_Spell_Chips').filter((c) => c.tree === tree).length;
  // The chips of the volley are long gone.
  chips();
  sim.teleport(beside.x, beside.z);
  // A slow frame: the ice comes off on one tick and the elf wakes the spruce on the next.
  sim.advance(2);
  chips();
  sim.advance(3);
  expect(chips()).toBeGreaterThan(25);
});

it('stands still while another rule has the stage', async () => {
  const { sim, stands, placed } = await enchanted(0);
  const [tree] = stands;
  if (!tree) throw new Error('no enchanted spruce');
  sim.teleport(tree.x + 1.5, tree.z);
  sim.advance(FREEZE_TICKS - 4);
  const needles = () => placed('Ice_Spell_Ice_Needle').map(({ at }) => at.toArray());
  expect(sim.takeStage('trukdis-15', 'watch')).toBe(true);
  const stood = needles();
  expect(stood.length).toBeGreaterThan(0);
  sim.advance(7);
  expect(needles()).toEqual(stood);
});

it('needles leave from where they waited, on a slope too', async () => {
  const { sim, stands, placed } = await enchanted(0);
  let waiting = 0;
  let flying = 0;
  for (const tree of stands) {
    sim.teleport(tree.x + 1.5, tree.z);
    sim.advance(FREEZE_TICKS - 3);
    const near = () =>
      placed('Ice_Spell_Ice_Needle').filter(
        ({ at }) => Math.hypot(at.x - tree.x, at.z - tree.z) < 0.95,
      );
    let before = near();
    for (let i = 0; i < 12; i++) {
      sim.advance(1);
      const now = near();
      for (const { at } of now) {
        const floor = Math.max(
          groundHeight(sim.world, at.x, at.z),
          heightAt(sim.world, at.x, at.z),
        );
        expect(at.y).toBeGreaterThan(floor);
        const away = (n: { at: THREE.Vector3 }) => Math.hypot(n.at.x - at.x, n.at.z - at.z);
        const was = before.toSorted((a, b) => away(a) - away(b))[0];
        if (!was || away(was) > 1.5 * NEEDLE_SPEED * DT) continue;
        if (away(was) > 0.5 * NEEDLE_SPEED * DT) flying++;
        else waiting++;
        expect(Math.abs(at.y - was.at.y)).toBeLessThan(0.12);
      }
      before = now;
    }
  }
  expect(waiting).toBeGreaterThan(NEEDLES);
  expect(flying).toBeGreaterThan(NEEDLES);
});

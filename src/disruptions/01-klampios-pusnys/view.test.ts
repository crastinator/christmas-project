import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import type { RuleViewContext } from '../../rules/rule';
import { MutableClock } from '../../sim/clock';
import { createFlatWorld } from '../../world/flatWorld';
import { generateDrifts } from './logic';
import { setupDriftView } from './view';

describe('trukdis-01 view', () => {
  it('frees every mesh, geometry and material it created on dispose', () => {
    const world = createFlatWorld(3);
    const drifts = generateDrifts(world, createRng(3).fork('drift-test'), 4);
    const objects: THREE.Object3D[] = [];
    const frames: ((alpha: number) => void)[] = [];
    const view: RuleViewContext = {
      addToWorld: (obj) => objects.push(obj),
      addIndicator: () => undefined,
      addButton: () => undefined,
      addShot: () => undefined,
      onFrame: (fn) => frames.push(fn),
      waiting: () => false,
      lowDetail: () => false,
      elf: () => null,
      hideTree: () => () => undefined,
    };
    const owned: (() => void)[] = [];
    const player = { x: 0, z: 0, y: 0, airborne: false, held: false };
    setupDriftView(
      view,
      world,
      drifts,
      { player, clock: new MutableClock(), inDrift: () => true, factor: () => 0.5 },
      (fn) => owned.push(fn),
    );
    for (const fn of frames) fn(0);

    const meshes = objects.filter(
      (o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh,
    );
    expect(meshes.length).toBe(3);
    const disposed = new Set<object>();
    for (const m of meshes) {
      const mat = m.material as THREE.Material;
      m.addEventListener('dispose', () => disposed.add(m));
      m.geometry.addEventListener('dispose', () => disposed.add(m.geometry));
      mat.addEventListener('dispose', () => disposed.add(mat));
    }
    for (const fn of owned) fn();
    for (const m of meshes) {
      expect(disposed.has(m)).toBe(true);
      expect(disposed.has(m.geometry)).toBe(true);
      expect(disposed.has(m.material as THREE.Material)).toBe(true);
    }
  });
});

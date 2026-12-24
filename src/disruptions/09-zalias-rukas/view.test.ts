import * as THREE from 'three';
import { expect, it } from 'vitest';
import { groundHeight } from '../../render/levelView';
import type { ViewHost } from '../../rules/rule';
import { Simulation } from '../../sim/simulation';
import { heightAt } from '../../world/height';
import { CLOUDS, FADE_TIME, FOG_TAG, RELEASE_TIME } from './logic';
import rule from '.';

it.each([1, 4])('globe %i: the fog is drawn on its clouds until the globe is solved', (globe) => {
  const world = new THREE.Group();
  const frames: ((alpha: number) => void)[] = [];
  const undo = (): void => undefined;
  const view: ViewHost = {
    addToWorld: (o) => {
      world.add(o);
      return undo;
    },
    addIndicator: () => undo,
    addButton: () => undo,
    addShot: () => undo,
    hideTree: () => undo,
    lowDetail: () => false,
    elf: () => null,
    onFrame: (fn) => {
      frames.push(fn);
      return undo;
    },
  };
  const sim = new Simulation({
    seed: 12345,
    globeIndex: globe,
    rules: [rule],
    activeRules: [rule.id],
    view,
  });
  const fog = world.getObjectByName('Green_Fog');
  if (!(fog instanceof THREE.InstancedMesh)) throw new Error('no fog');
  const opacity = () => {
    for (const fn of frames) fn(1);
    return fog.visible ? (fog.material as THREE.Material).opacity : 0;
  };
  sim.advance((RELEASE_TIME * 60) / 2);
  const half = opacity();
  expect(half).toBeGreaterThan(0.1);
  sim.advance((RELEASE_TIME * 60) / 2);
  expect(opacity()).toBeGreaterThan(half);
  expect(opacity()).toBeCloseTo(0.42, 2);
  const clouds = sim.zones.all(FOG_TAG).map((z) => z.shape as { x: number; z: number; r: number });
  expect(clouds).toHaveLength(CLOUDS);
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  for (let i = 0; i < fog.count; i++) {
    fog.getMatrixAt(i, m);
    at.setFromMatrixPosition(m);
    expect(clouds.some((c) => Math.hypot(c.x - at.x, c.z - at.z) <= c.r)).toBe(true);
  }

  // On the ledge: watch a cloud until it has lain on one raised level for a second.
  const cave = sim.world.heights !== null;
  const level = (k: number) => {
    const c = sim.zones.all(FOG_TAG)[k]?.shape as { x: number; z: number };
    return heightAt(sim.world, c.x, c.z);
  };
  let k = 0;
  for (let t = 0, steady = 0; cave && steady < 60; t++) {
    if (t > 60 * 120) throw new Error('no cloud on the ledge');
    const was = level(k);
    sim.advance(1);
    steady = was > 0 && level(k) === was ? steady + 1 : 0;
    if (steady === 0) k = (k + 1) % CLOUDS;
  }
  opacity();
  const puffs = fog.count / CLOUDS;
  for (let i = k * puffs; i < (k + 1) * puffs; i++) {
    fog.getMatrixAt(i, m);
    at.setFromMatrixPosition(m);
    const up = at.y - (cave ? level(k) : groundHeight(sim.world, at.x, at.z));
    expect(up).toBeGreaterThan(0.2);
    expect(up).toBeLessThan(1.5);
  }

  sim.events.emit('globe:complete', {});
  sim.advance((FADE_TIME * 60) / 2);
  expect(opacity()).toBeGreaterThan(0);
  expect(opacity()).toBeLessThan(0.42);
  sim.advance(FADE_TIME * 60);
  expect(opacity()).toBe(0);
});

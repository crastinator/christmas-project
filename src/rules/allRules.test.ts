import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DISRUPTIONS } from '../disruptions';
import { mountInto } from '../render/dispose';
import { Simulation } from '../sim/simulation';
import type { ViewHost } from './rule';

/** The level's view without a renderer: the real mount, no HUD, no frames, models never load. */
function headlessView(): { host: ViewHost; level: THREE.Group } {
  const level = new THREE.Group();
  const host: ViewHost = {
    addToWorld: mountInto(level),
    addIndicator: () => () => undefined,
    onFrame: () => () => undefined,
    withModels: () => () => undefined,
  };
  return { host, level };
}

type Resource = THREE.BufferGeometry | THREE.Material;

function resourcesUnder(root: THREE.Object3D): Set<Resource> {
  const out = new Set<Resource>();
  root.traverse((o) => {
    const m = o as Partial<THREE.Mesh>;
    if (m.geometry) out.add(m.geometry);
    for (const mat of [m.material ?? []].flat()) out.add(mat);
  });
  return out;
}

/** Regression net: every disruption at once, many seeds, scripted input. New rules join automatically. */
describe('all rules together', () => {
  const ids = DISRUPTIONS.map((d) => d.id);

  it('have unique ids, days and complete metadata', () => {
    expect(new Set(ids).size).toBe(ids.length);
    const days = DISRUPTIONS.map((d) => d.day);
    expect(new Set(days).size).toBe(days.length);
    for (const d of DISRUPTIONS) {
      expect(d.kind).toBe('disruption');
      expect(d.id).toBe(`trukdis-${String(d.day).padStart(2, '0')}`);
      expect(d.task).toBeDefined();
      expect(d.activation).toBeDefined();
    }
  });

  it('run together without errors and keep the elf in bounds', () => {
    for (let seed = 0; seed < 20; seed++) {
      const sim = new Simulation({ seed, rules: DISRUPTIONS, activeRules: ids });
      for (let i = 0; i < 3000; i++) {
        sim.tick({ moveX: Math.sin(i * 0.013 + seed), moveZ: Math.cos(i * 0.007 * (seed + 1)) });
        const p = sim.player;
        if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) throw new Error(`NaN at ${seed}/${i}`);
      }
      expect(Math.hypot(sim.player.x, sim.player.z)).toBeLessThanOrEqual(sim.world.grid.radius);
    }
  });

  it('tear down to the same baseline in any order', () => {
    const sim = new Simulation({ seed: 4, rules: DISRUPTIONS, activeRules: ids });
    sim.advance(120, { moveX: 1, moveZ: 0.2 });
    for (const id of [...ids].reverse()) sim.rules.deactivate(id);
    expect(sim.zones.all().length).toBe(0);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.tickHookCount()).toBe(0);
    expect(sim.events.listenerCount()).toBe(0);
    expect(sim.hooks.tapCount()).toBe(0);
    expect(sim.scheduler.count()).toBe(0);
    expect(sim.inputTransforms.count()).toBe(0);
  });

  it('free every view object they added when switched off', () => {
    const { host, level } = headlessView();
    const sim = new Simulation({ seed: 4, rules: DISRUPTIONS, activeRules: ids, view: host });
    sim.advance(120, { moveX: 1, moveZ: 0.2 });
    const resources = resourcesUnder(level);
    expect(level.children.length).toBeGreaterThan(0);
    const freed = new Set<Resource>();
    for (const r of resources) {
      r.addEventListener('dispose', () => freed.add(r));
    }
    for (const id of [...ids].reverse()) sim.rules.deactivate(id);
    expect(level.children.length).toBe(0);
    expect([...resources].filter((r) => !freed.has(r)).map((r) => r.type)).toEqual([]);
  });
});

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import type { ViewHost } from '../../rules/rule';
import { Simulation } from '../../sim/simulation';
import { ARRIVE_DELAY } from './logic';
import rule from '.';

const unload = vi.hoisted(() => vi.fn());
vi.mock('howler', () => ({
  Howl: class {
    state = () => 'unloaded';
    unload = unload;
  },
}));

const disposed = vi.fn();
vi.mock('../../render/kit', () => ({
  actorLoader: () => () => {
    const scene = new THREE.Group();
    for (const name of ['Leader', 'Middle', 'Chick', 'Body', 'Head', 'BrowL', 'BrowR']) {
      const o = new THREE.Group();
      o.name = name;
      scene.add(o);
    }
    return Promise.resolve({
      scene,
      mixer: new THREE.AnimationMixer(scene),
      actions: new Map(),
      dispose: disposed,
    });
  },
}));

describe('trukdis-13 view', () => {
  it('draws one body per penguin, tells the attack and the gift, and takes everything away', async () => {
    const world = new THREE.Group();
    const frames = new Set<(alpha: number) => void>();
    const indicators = new Set<Parameters<ViewHost['addIndicator']>[0]>();
    const view: ViewHost = {
      addToWorld: (o) => {
        world.add(o);
        return () => o.removeFromParent();
      },
      addIndicator: (def) => {
        indicators.add(def);
        return () => indicators.delete(def);
      },
      addButton: () => () => undefined,
      addShot: () => () => undefined,
      hideTree: () => () => undefined,
      lowDetail: () => true,
      elf: () => null,
      onFrame: (fn) => {
        frames.add(fn);
        return () => frames.delete(fn);
      },
    };
    const sim = new Simulation({
      seed: 12345,
      globeIndex: 1,
      rules: [rule],
      activeRules: [rule.id],
      view,
    });
    const frame = () => {
      for (const fn of frames) fn(1);
    };
    const shown = () => [...indicators].filter((i) => i.visible()).map((i) => i.text());
    // The three loads, and the promise that waits for all of them.
    for (let i = 0; i < 6; i++) await Promise.resolve();
    frame();
    expect(world.getObjectByName('Angry_Penguins')?.visible).toBe(false);

    sim.events.emit('cheer', { amount: 12, total: 12 });
    sim.advance(ARRIVE_DELAY + 2);
    frame();
    for (const look of ['Leader', 'Middle', 'Chick']) {
      const bird = world.getObjectByName(`Penguin_${look}`);
      expect(bird?.visible).toBe(true);
      const bodies = ['Leader', 'Middle', 'Chick'].filter((n) => bird?.getObjectByName(n));
      expect(bodies).toEqual([look]);
    }
    expect(shown()).toContain(t('hud.penguins', { n: 3, total: 12 }));

    sim.interactions.get(`${rule.id}/gift`)?.act();
    sim.advance(1);
    frame();
    expect(shown()).toEqual([t('hud.penguinGift', { from: 12, to: 9 })]);

    sim.rules.deactivate(rule.id);
    expect([world.children.length, frames.size, indicators.size]).toEqual([0, 0, 0]);
    expect(disposed).toHaveBeenCalledTimes(3);
    expect(unload).toHaveBeenCalledTimes(1);
  });
});
